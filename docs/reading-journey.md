# Reading journey

## My statistics on the server

Pagewave v26.0.0 combines listening from devices signed into the same Pagewave account. Update Companion first. The existing Windows reports still work locally, and earlier servers can continue to use their original device report.

1. On Windows, select **Reading journey → My statistics** with a connected account, or press **Ctrl + K** and search for **Shared statistics**. On Companion, Android and Fire TV, open **Statistics**. Friends also offers **My statistics** on supported accounts.
2. Connect the device when prompted and select **Enable shared statistics**. This saves book IDs, device types, session times and playback totals for your account. Use trusted home Wi-Fi for a direct HTTP connection. On HTTP your access token and statistics cross the network unencrypted.
3. Choose **Privacy** to control the following features separately. Social options appear for accounts with sharing access. For a [Listen Party](listen-together.md), turn on private history before you start.

| Setting | What it enables |
| --- | --- |
| Detailed playback | Measure the passages you play in future audiobook sessions. Reading and podcast counters send time without titles. Reading time is an estimate and stops after two minutes without interaction. |
| Private party history | Record the group timeline and your own playback. See your recap and gaps under **Together**. Choose **Save for later** to add a passage to your catch-up queue. **Play** streams just that passage without moving your personal bookmark. You still need access to the recording. |
| Friend comparisons | Compare shared books and time with friends who also enable comparisons. Both people need recorded party history. Joint time counts overlapping playback. |
| Monthly leaderboard | Other participants see your display name and totals for time, finishes, streak, hosting, new authors, series and personal goal percentage. Set a minutes target here. The server owner can also set the cooperative monthly time and book targets. |

In **Privacy**, use **Pause on all devices** to stop new server statistics, switch off the options above and keep previous history. **Erase statistics** removes this account’s server history, recaps, queue of missed passages and dashboard sharing choices. Your library progress, notes, ratings, local Windows history, shared groups and the administrator’s room history are separate.

### Choose your home time zone

In 26.7, open **Statistics → Privacy → Home time zone**, choose a region such as **Europe/London** and select **Save time zone**. Personal days, streaks and peak hours follow the saved region on every connected device, including daylight saving changes. Travelling does not change the setting. Leaderboards and shared monthly goals use UTC so everyone has the same cutoff.

### Reading your dashboard

- **Overview** compares the last seven days with the previous seven. Choose a period for totals, or select a day on the chart. Dates and streaks use your home time zone. The default is UTC. At 1.5×, ten minutes of listening covers fifteen minutes of narration. Reading time counts towards activity and is excluded from playback speed.
- **Habits** breaks down time by genre, narrator, series, device, format, completion, rereads, weekday and hour. A reread starts with a new session after the saved completion date. An imported finish without a date stays unclassified.
- **Books** shows individual sessions, ratings, note counts and bookmarks. Search by title or author and sort by most recent or most heard. The chapter timeline separates coverage, replayed passages, missed party audio and unmeasured time. Coverage is estimated from playback reports. Pauses and jumps do not earn coverage. Offline time, old sessions and sleeping devices can leave gaps. An abrupt server shutdown can also lose the most recent few seconds of party statistics.
- **Together** shows your party history, saved passages, mutual comparisons and the monthly group challenge. Change the leaderboard metric to compare different goals. Finishes, new authors and completed series refresh when each participant opens their report. The existing Friends challenge runs independently.
- **Insights** compares listening patterns and estimates sessions remaining. With enough solo history, Pagewave projects finish dates for a book and the available volumes of a series using your pace over the last 28 days.
- **Achievements** shows progress towards milestones and lets you apply unlocked colours on this device. **Parallel Reads** uses overlapping reading dates. For **Double Life**, choose two finished recordings and confirm you read them in tandem. You can remove the entry later.

## Windows statistics

Open **Reading journey** on Windows. Press **Ctrl + K** to jump to a view by name. Use the year selector for annual charts. Series and server statistics have their own time periods.

![Yearly patterns in a sample library](images/listening-patterns.png)

| View | Try this |
| --- | --- |
| Overview | Set an annual goal, compare monthly listening with last year and check your projected year-end totals. The lower calendar filters the list of finishes. |
| Patterns | Pick a day on the heatmap, an hour on the clock or a row in the genre, weekday and star charts. The clock measures time per hour. Its book list shows sessions that started in that hour. |
| Records | Compare your narrators, series and longest listens. Choose **View stats** on a book to see its history and notes. Open **Book DNA** for themes. |
| Series | Compare ratings in reading order and see the time remaining at each recording's speed. Select a cover or open its reading map. |
| Timeline | Browse your yearly bookshelf, first recorded listens, recorded finish dates, DNF changes and completed series. |
| Universe | Each star opens a book. Colour represents genre, a halo marks active titles and gold identifies six-star ratings. Size follows time heard in the chosen year. Select a series name to focus it. |
| My statistics | Compare listening across devices for a connected account. The older Devices report remains available for legacy setups. |

## Goals, rewards and sharing

- **Annual goals** sets your book and hour targets. Year-end projections extrapolate your daily average since January. Series and backlog estimates use the last 28 calendar days and assume all that time goes towards the selection. They exclude DNF and completed recordings.
- **Passport → Trophy cabinet & rewards** tracks nine additional milestones. Earn a frame, a starry player backdrop or illustrated trophies.
- **Wrapped** creates a monthly or annual recap. **More cards** opens yearly collections including favourites, top narrators, milestones, series, personality and cover collages. Pick portrait, square or story, review the preview and save a PNG locally. Unavailable artwork uses a lettered jacket.
- **Tracking** pauses or resets the active Windows profile. A local reset leaves the Pi's separate history alone.

## Share listening time on your home network

For v26.0.0 use [My statistics](#my-statistics-on-the-server). The following instructions cover the original device report.

Install [Companion 8](../pi/README.md) on the Pi that hosts Audiobookshelf. Use the account already authorised for the [Missing books integration](wizarrd.md). The same account restriction applies to statistics. You can use Pagewave's local statistics without this integration.

1. On Windows open **Statistics → Devices**. On iPhone open **Home → Statistics**. On Android open **Statistics** from Home. Fire TV has a **Statistics** tab above the shelf.
2. Use direct Audiobookshelf sign-in on your devices. Enable shared statistics, then connect each native app when prompted. The Pi validates the current access token against its own Audiobookshelf server. Home HTTP is unencrypted. Only enable this on a trusted network. Do not expose Companion to the internet.
3. Listen to an Audiobookshelf book. Refresh the device report to see the combined time, breakdown by device and most-heard titles. Windows also shows active days in the last four weeks. Your PC can be off while you listen on the other devices.
4. **Pause on all devices** stops the Pi recording new sessions. Windows **Erase Pi history** deletes this account's shared statistics. Neither action changes your playback positions.

The Pi stores book IDs, device types, start times, listening durations and audio time covered. It updates the same visit as playback continues, so repeating a request does not add that time twice. Native devices and the browser need a connection to the Pi. Listening while disconnected may be missing. This report is separate from local statistics. Other listeners' Windows profiles stay private.

## How the numbers work

Local time tracks real listening, excluding seeks. Session averages and speed calculations start with v8. A new Windows visit begins when the book, day or device changes, or after a five-minute break. At 1.5×, ten minutes spent listening covers fifteen minutes of narration and saves five minutes. Slower playback can show extra time instead.

Pagewave does not reconstruct sessions from a synced position. Imported completion dates can contribute to a year without adding listening hours. Counts and series totals use the individual recordings in your library, including multipart titles. A series milestone covers all owned volumes and does not imply that no further volumes exist.
