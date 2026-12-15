<p align="center">
  <img src="docs/images/pagewave.svg" alt="Pagewave" width="100%">
</p>

<p align="center">
  <strong>Listen on Windows, Android phones and Fire TV. Read along on your PC.</strong><br>
  Build a bookcase of your favourites, listen offline and follow the narration on the page.
</p>

<p align="center">
  <strong><a href="https://github.com/jetrocket1/pagewave/releases/latest">Download for Windows x64</a></strong>
  · <a href="docs/guide.md">User guide</a>
  · <a href="docs/connect.md">Pagewave Connect</a>
  · <a href="docs/firetv.md">Android and Fire TV</a>
  · <a href="docs/guide.md#keyboard-shortcuts">Shortcuts</a>
  · <a href="docs/development.md">Build from source</a>
</p>

![A walnut bookcase in Pagewave with books facing out, titles on spines, a brass lamp and a sleeping cat](docs/images/bookcase.png)

## Take your book with you

Install the **Android APK** from the [latest release](https://github.com/jetrocket1/pagewave/releases/latest) on your phone or Android-based Fire TV. Connect to a shared shelf on your PC, or sign in directly to Jellyfin or Audiobookshelf. On phones, open a title and tap **Download** to listen without a connection. [Set up your device and sync your place](docs/firetv.md).

## Start listening on Windows

1. **Install Pagewave.** On the [latest release](https://github.com/jetrocket1/pagewave/releases/latest), open **Assets** and download the file ending in `Setup-x64.exe`. Close Pagewave before running it.
2. **Add a book.** Drop an MP3, M4B or folder onto the library. Click a cover to see chapters, or press play to start listening. Pagewave remembers your place.
3. **Make it yours.** Open **My bookcase → Add items**. Drag books between shelves, switch covers to spines and add a framed photo. Under **Style**, choose a wood finish, adjust the lighting and set the bookcase as your home screen.

Windows 10 (1809+) or Windows 11, x64. No account is needed for local books or updates. The installer is unsigned, so Windows may show an unknown-publisher warning. [Check the download and system requirements](docs/guide.md#install-on-windows).

Already using Pagewave v1.3.0 or later? Open **Settings → Updates → Check now** (or **Updates** in the sidebar on earlier versions) to get the latest version.

The [sidebar](docs/guide.md#find-your-way-around) keeps **All books**, **In progress** and **Play queue** at the top. Expand **History** to revisit books you finished or set aside. The shuffle and circular arrows beside Settings open **Mystery pick** and **Scan for books**.

**Make the sidebar yours.** Drag a shortcut into place, or right-click the sidebar to [choose what to show](docs/guide.md#customise-the-sidebar). Your layout stays on this PC and is included in library backups.

## True black and nine colour schemes

Press **Ctrl+,** in the library or click the **Settings** cog. Switch on **True black** for a pure black library and player. Switch it off to restore your previous colours. To bring the same look to your books, choose **Settings → EPUB reader → Match app**.

[![Pagewave in True black](docs/images/true-black.png)](docs/guide.md#customise-pagewave)

Open [**Settings → Appearance**](docs/guide.md#customise-pagewave) to preview all nine schemes, pick a custom accent, resize covers or hide the wooden shelves.

[![Pagewave with the Orchid scheme and a live preview of the appearance settings](docs/images/appearance.png)](docs/guide.md#customise-pagewave)

## Read along or find a line you remember

Open the [Character Codex](docs/guide.md#character-codex) from the reader’s **⋯** menu to browse suggested names, save notes and look back at finished earlier volumes.

**Who was that again?** Select a name in the EPUB and choose [**Find earlier mentions**](docs/guide.md#name-finder). Pagewave shows the most recent passages first and stops at the exact spot you highlighted. It searches only the open EPUB, on your PC.

**Returning after a break?** Choose [**⋯ → Previously in this book**](docs/guide.md#previously-in-this-book). Catch up with short extracts from earlier pages, including passages you bookmarked and characters in your Codex.

![Personal recap showing earlier passages from the current EPUB](docs/images/recap.png)

Open a book, choose **Attach EPUB** and turn on **Follow audio**. Pagewave highlights individual words and turns the page as you listen. Turn a page yourself to read ahead, then switch following back on to catch up.

Click a paragraph and choose **Sync here** or select a word and press **Ctrl+Shift+S**. Pagewave remembers multiple timing points. If you have a timed transcript, import it from **⋯ → Read-along timing**. Matching runs on your PC.

| Follow the narration in dark mode | Search the EPUB in sepia |
| --- | --- |
| [![A highlighted passage in the dark EPUB reader](docs/images/reader.png)](docs/images/reader.png) | [![Two search results with estimated audio times and Listen buttons](docs/images/find.png)](docs/images/find.png) |
| Select a passage and press **Ctrl+B** to save the text and audio time together. | Press **Ctrl+F** and choose **Listen** beside a match to hear that passage. |

Pagewave estimates timing between matching cues or manual corrections. Without these it uses [chapter lengths and word counts](docs/guide.md#follow-the-narrator).

## Reading desk

Press **Ctrl+Shift+B** or open [**History → Reading desk**](docs/guide.md#reading-desk). Search all your saved passages and notes, jump back to a bookmark, or turn a favourite line into a PNG quote card on your PC.

Want to finish by the weekend? Open a book and choose **Plan**. Set a finish date to see how long to listen today at your preferred speed and where to stop in the recording.

![Creating a Midnight quote card from an EPUB passage](docs/images/quote-card.png)

## Expand the player

Press **F11** for full-screen listening with a softly moving backdrop in the colours of your current cover. Press **Esc** to return to the expanded player.

![Immersive full-screen playback](docs/images/immersive.png)

Click the **up arrow** beside the title in the bottom bar for a larger cover, current chapter and playback controls. Click the down arrow or press **Esc** to return to your shelf without interrupting the audio. The arrow stays out of the way while you’re reading an EPUB.

[![Expanded player with the current chapter, progress and listening controls](docs/images/expanded.png)](docs/guide.md#expanded-player)

## Keep listening while you work

Each book remembers its playback speed. **Smart resume** replays ten seconds after a five-minute break and protects your saved position until you catch up. Use **Undo seek** or **Ctrl+Z** after a mistaken jump. Compatible Windows media controls can play, pause and skip while another app has focus.

Press **Ctrl+Shift+M** to pin the mini player above your other windows. Click the cover to return to the library.

![Pagewave mini player with playback speed, chapter, bookmark and volume controls](docs/images/mini.png)

- **See when the chapter will finish.** Select **Book** beside the playback bar to [switch to chapter time](docs/guide.md#chapter-or-whole-book-time). Pagewave shows the estimated finish time at your current speed. Pause to see how many minutes of listening remain.
- **Set your pace.** Click **1×** to [change playback speed](docs/guide.md#listening-tools) from 0.5× to 2× in 0.05× steps and see how much listening time is left.
- **Queue a series.** Add the remaining books in reading order. Pagewave skips finished titles and books marked *did not finish*.
- **Set the mood.** Mix rain, ocean waves or a crackling fire beneath the narration. All three [soundscapes](docs/guide.md#listening-tools) work offline.
- **Fall asleep mid-chapter.** Fade out at the chapter boundary and save a bookmark where you started the timer. The next book waits until morning.

## Your library and listening history

Open **Statistics → Passport** for stamps and achievement progress. Unlock a golden cup, crescent moon, lighthouse and compass to display on your bookcase.

![Reading passport with earned decorations and stamps](docs/images/passport.png)

Create [smart shelves](docs/guide.md#smart-shelves-and-discovery) with rules, see missing volumes in **Series**, or choose **Mystery pick** for a suggestion from your collection.

In [**Settings**](docs/guide.md#library-and-playback), choose **Backup & relink** to export or restore a library or find moved books. **Offline downloads** shows how much space each book uses. **Playback** lets you set a starting speed for new books, switch to chapter time and turn smart resume on or off.

Missing artwork? Open a book and choose [**Find cover**](docs/guide.md#find-a-cover). Pick **Choose from PC** to preview your own JPEG or PNG, or search Open Library. Your chosen artwork works offline.

Pagewave checks saved folders for new books when it opens. Use **Settings → Library folders** to change this or manage your folders. You can always select [**Scan for books**](docs/guide.md#scan-for-new-books) to check again.

In **All books**, choose **Group by series** to stack the covers of related books. Open a stack to pick a volume in reading order. You can still filter by rating or narrator and see standalone books alongside your series.

Use **Edit book → Narrated by** to add a missing credit. **Remove from In progress** puts a book aside and keeps your place.

**Statistics** turns your listening year into a shelf of 12 book spines. Pick a month to explore your listening calendar, then choose a day to see what you finished. Sort the books by date or rating. You can pause tracking or reset its history in **Settings → Reading statistics**.

| [Organise your shelves](docs/guide.md#import-your-audiobooks) | [Track listening goals](docs/guide.md#ratings-series-and-statistics) |
| --- | --- |
| [![Library covers with progress, favourites and star ratings](docs/images/library.png)](docs/images/library.png) | [![Listening hours by month, annual book goal and streaks](docs/images/stats.png)](docs/images/stats.png) |
| Sort by rating, keep a book on several shelves and save a sixth star for a favourite. | Set a goal for hours or books. See monthly listening time, finished books and streaks. |

*Screenshots use a sample library and fictional listening history.*

## Connect a library

Open **Settings → Connections** to stream or download books from [Audiobookshelf](docs/guide.md#audiobookshelf), [Jellyfin](docs/guide.md#jellyfin) or [Google Drive](docs/guide.md#google-drive). Direct Drive access requires a desktop OAuth client. A synced Drive folder also works as a local folder.

Your positions, ratings, notes and statistics stay on this PC. Local audio stays in its original folder. [See what to back up](docs/guide.md#storage-and-backups).

## Help and feedback

[Browse the release notes](https://github.com/jetrocket1/pagewave/releases) · [Report a problem or suggest a feature](https://github.com/jetrocket1/pagewave/issues) · [Build and test Pagewave](docs/development.md)

For a bug report, include your Windows and Pagewave versions, the file format or service, and what happened. Leave out private file paths, server addresses, sign-in details and books.
