# Reading journey

Open **Statistics** on Windows. Press **Ctrl + K** to jump to a view by name. Use the year selector for annual charts and the two all-time views for your series and shared devices.

![Yearly patterns in a sample library](images/listening-patterns.png)

| View | Try this |
| --- | --- |
| Overview | Set an annual goal, compare monthly listening with last year and check your projected year-end totals. The lower calendar filters the list of finishes. |
| Patterns | Pick a day on the heatmap, an hour on the clock or a row in the genre, weekday and star charts. The clock measures time per hour. Its book list shows sessions that started in that hour. |
| Records | Compare your narrators, series and longest listens. Choose **View stats** on a book to see its history and notes. Open **Book DNA** for themes. |
| Series | Compare ratings in reading order and see the time remaining at each recording's speed. Select a cover or open its reading map. |
| Timeline | Browse your yearly bookshelf, first recorded listens, recorded finish dates, DNF changes and completed series. |
| Universe | Each star opens a book. Colour represents genre, a halo marks active titles and gold identifies six-star ratings. Size follows time heard in the chosen year. Select a series name to focus it. |
| Devices | Connect to Pi Companion and compare totals and recent listening for this account. |

## Goals, rewards and sharing

- **Annual goals** sets your book and hour targets. Year-end projections extrapolate your daily average since January. Series and backlog estimates use the last 28 calendar days and assume all that time goes towards the selection. They exclude DNF and completed recordings.
- **Passport → Trophy cabinet & rewards** tracks nine additional milestones. Earn a frame, a starry player backdrop or decorations for **My bookcase → Add items → Decor**.
- **Wrapped** creates a monthly or annual recap. **More cards** opens yearly collections including favourites, top narrators, milestones, series, personality and cover collages. Pick portrait, square or story, review the preview and save a PNG locally. Unavailable artwork uses a lettered jacket.
- **Tracking** pauses or resets the active Windows profile. A local reset leaves the Pi's separate history alone.

## Share listening time on your home network

Install [Companion 8](../pi/README.md) on the Pi that hosts Audiobookshelf. Use the account already authorised for the [Missing books integration](wizarrd.md). The same account restriction applies to statistics. You can use Pagewave's local statistics without this integration.

1. On Windows open **Statistics → Devices**. On iPhone open **Home → Statistics**. On Android open **Statistics** from Home. Fire TV has a **Statistics** tab above the shelf.
2. Use direct Audiobookshelf sign-in on your devices. Enable shared statistics, then connect each native app when prompted. The Pi validates the current access token against its own Audiobookshelf server. Home HTTP is unencrypted. Only enable this on a trusted network. Do not expose Companion to the internet.
3. Listen to an Audiobookshelf book. Refresh the device report to see the combined time, breakdown by device and most-heard titles. Windows also shows active days in the last four weeks. Your PC can be off while you listen on the other devices.
4. **Pause on all devices** stops the Pi recording new sessions. Windows **Erase Pi history** deletes this account's shared statistics. Neither action changes your playback positions.

The Pi stores book IDs, device types, start times, listening durations and audio time covered. It updates the same visit as playback continues, so repeating a request does not add that time twice. Native devices and the browser need a connection to the Pi. Listening while disconnected may be missing. This report is separate from local statistics. Other listeners' Windows profiles stay private.

## How the numbers work

Local time tracks real listening, excluding seeks. Session averages and speed calculations start with v8. A new Windows visit begins when the book, day or device changes, or after a five-minute break. At 1.5×, ten minutes spent listening covers fifteen minutes of narration and saves five minutes. Slower playback can show extra time instead.

Pagewave does not reconstruct sessions from a synced position. Imported completion dates can contribute to a year without adding listening hours. Counts and series totals use the individual recordings in your library, including multipart titles. A series milestone covers all owned volumes and does not imply that no further volumes exist.
