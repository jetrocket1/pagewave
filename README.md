# Pagewave

Pagewave is a Windows audiobook player with a virtual bookshelf, an EPUB reader and support for Google Drive, Audiobookshelf and Jellyfin.

## Install on Windows

1. Download the **Setup-x64.exe** asset from [GitHub Releases](https://github.com/jetrocket1/pagewave/releases/latest). No GitHub account or token is needed.
2. Close Pagewave if it is running. Open the installer, choose whether to add a desktop shortcut and select **Install**.
3. Open **Pagewave** from the Start menu. If you used the portable build, your shelves and positions carry over on the same Windows account.

The installer targets Windows 10 version 1809 or newer and Windows 11 on x64 with .NET Framework 4.8 or later. It installs for the current user under `%LOCALAPPDATA%\Programs\Pagewave` by default. Keep the PC online if prerequisites are missing. Setup installs [Microsoft's WebView2 Evergreen Runtime](https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution) if needed. If FFmpeg or FFprobe is absent from PATH, Setup downloads [Gyan's FFmpeg 9.1 essentials build](https://github.com/GyanD/codexffmpeg/releases/tag/9.1), verifies its SHA-256 hash and installs both tools privately with Pagewave.

The installer is unsigned. Windows may show an unknown-publisher warning. To check the download, run `Get-FileHash .\Pagewave-*-Setup-x64.exe -Algorithm SHA256` in PowerShell and compare the matching file with the checksum on the release.

To uninstall, select **Pagewave** in Windows Settings → Apps. Setup leaves your books, progress, cached downloads and saved connections under the original profile path. Disconnect services in the app first if you want to clear their saved sign-ins.

## Updating Pagewave

If you use version 1.2.0 or earlier, install version 1.3.0 or later once using the steps above. From version 1.3.0, Pagewave checks the public GitHub repository for a newer stable release at launch and every 24 hours while open. Open **Updates** in the sidebar to disable automatic checks or **Check now** at any time. The check sends no library, listening history or account credentials.

1. When a version appears next to **Updates**, open it to review the release notes.
2. Choose **Download update**. Pagewave verifies the Windows x64 installer against the size and SHA-256 digest reported by GitHub. You can keep listening while it downloads. The download stays in memory until you open setup or quit.
3. Choose **Open setup and close** when you’re ready. Pagewave saves your library and playback position, verifies the file again and opens the Windows installer. Complete setup and use the Start menu to open the updated app. If you ran a portable copy, use the newly installed copy from now on.

The updater accepts stable tags such as `v1.3.0` with a matching `Pagewave-1.3.0-Setup-x64.exe` asset up to 64 MiB. Unavailable updates and failed checks leave the current installation in place. The [release page](https://github.com/jetrocket1/pagewave/releases/latest) is also available for manual downloads.

## Build and launch from source

On Windows x64, install the Edge WebView2 runtime and make FFmpeg and FFprobe available on PATH. From the repository root, run the following in PowerShell.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File build.ps1
```

The first build downloads Microsoft's WebView2 SDK from NuGet. Double-click **Pagewave/Pagewave.exe** to launch. Keep the app folder and its contents together.

## Listening

1. Drag files or a folder onto the library, or choose **Add books**. The folder picker may refer to uploading files. All library processing happens on this PC.
2. Click a cover for chapters and playback, or use the play button on the cover. Click the title in the bottom player to return to the chapter list.
3. Use **Create a shelf**, then **Edit shelf** to choose its books. A book can belong to several shelves. The three dots on each book also let you change its title and author.
4. Close the app normally to save your position. When you reopen it, press Play to continue.

Pagewave reads common unencrypted audio files including MP3 and M4B. Codec support depends on the WebView2 runtime. It uses matching album tags or numbered filenames in the same folder to group parts. M4Bs stay separate by default. For exceptions, use **Add books → Combine files as one book** or **One book per file** on import. Already imported paths are skipped. To regroup a book, remove it from the library and import it again. This resets its progress.

To supply cover art, put a matching image beside the audio before importing. For example, use Book.jpg alongside Book.m4b, or cover.jpg for a folder. Pagewave also reads embedded artwork.

## My bookcase

Open **My bookcase** to curate a display without changing your library or ordinary shelves. On your first visit Pagewave starts with up to twelve favourites and books rated five or six stars. After that, you decide what stays on display.

- **Add items** lets you search your library, filter to favourites and place several books at once. Choose covers, spines or a mix. You can also choose **Display on bookcase** from a book’s three-dot menu.
- **Decor** includes a plant, a brass lamp, a globe, a sleeping cat, a mountain print and an adjustable empty space. Choose **Framed photo** for a JPEG or PNG from your PC. Pagewave stores a small local copy in the Frames folder and leaves the original alone. Removing the frame from the display leaves the cached copy on disk.
- **Arrange** lets you drag items between shelves. Select a book or object to change its size, move it with the arrow buttons or take it off display. Switch a book between cover and spine, align a shelf, or add a shelf with **+ Shelf**. Empty shelves can be removed. Choose **Done** to return to browsing.
- **Style** offers walnut, honey oak, ebony and birch, with warm lighting, an overall display size and **Open at startup**. Changes save automatically. Use **Ctrl+Z** or the undo arrow in Style or Arrange to reverse recent edits during this session.

Click a displayed book to open its details and listen. Narrow windows add extra planks as needed while keeping your chosen order and shelf groups.

## Listening tools

- **Play queue** in the sidebar lets you search for books, change their order, remove titles or start one immediately. You can also choose **Add to queue** from a book’s menu. In **Series**, choose **Queue series** to add the remaining volumes in order, skipping the current book, finished books, DNF titles and duplicates. Turn off **Play next automatically** to stop between books. The queue and this preference survive a restart.
- **Mini player** keeps playback controls above your other Windows apps. Use the small window button beside Next chapter or press **Ctrl+Shift+M**. Drag the title bar to move it. Click the cover, click Restore, or press **Esc** to return to the full app.
- **Soundscapes** adds a quiet background to the narration. Choose the waves button by Previous chapter, then try Window rain, Night tide or Hearth. Use Background volume to set the mix. These stereo sounds are generated locally and pause with the book. Select **Turn off** to return to narration alone.
- **Sleep timer** under the moon button stops playback after a set time or at the end of the current chapter. You can fade out the final ten seconds and save a bookmark called “Sleep timer started” to find your place the next morning. An active timer stops the queue from continuing into another book. Switching books cancels the timer. Seeking outside a timed chapter cancels the chapter stop.

## Ratings and unfinished books

Open a cover to choose one to five stars, or use the sixth star for an exceptional book. Choose **Clear** to remove the rating. Use **All ratings** to filter any shelf, or sort by **Highest rated**. These choices are stored in your Windows library and stay off connected services.

**DNF** means “did not finish”. It pauses that book and keeps both the rating and your position. Find it in **Did not finish**. Choose **Undo DNF** or play it again to remove the flag.

## Series and statistics

Open **Series** for reading order, finished counts and the next book to play. Pagewave uses available series metadata, titles such as “River Road, Book 2” and folders such as “River Road/Book 2 – Winter”. **Up next** skips finished and DNF books. Use **Edit book** to correct a series or enter a number such as 0.5 for a prequel. Clear the series name to remove a book from this view.

Open **Statistics → Annual goals** to set a listening target in hours, a book target, or both. Select a year to see its totals and monthly listening chart. A book counts once per calendar year, whether you reach the end or mark it finished. Books already finished before this update count towards the lifetime total only, as their completion dates are unknown.

Listening history starts with this version. One hour listening at double speed counts as one hour. Skips and pauses add no time. Current and best streaks use local calendar days with at least one second of listening. You have until the end of today to continue yesterday’s streak.

## Reading while listening

Open an audiobook and choose **Attach EPUB**. Pick a local, unencrypted EPUB with readable XHTML text. **Read & listen** reopens it later. Use the section menu, text size buttons, and the audio controls at the bottom. Pagewave saves the reading and listening positions separately.

Press **Ctrl+F** in the EPUB reader or select the magnifying glass to find text across all sections. Select a passage to highlight it while keeping the audio position, or choose **Listen** beside a result to play from its estimated timestamp. Finding text uses the same chapter matching as **Follow audio**. The result stays on the page until you turn following on again or navigate elsewhere.

**Pages** fits text to the window. Use Previous and Next, the mouse wheel, Page Up and Page Down, or the arrow keys to turn pages. Hold Ctrl with the left or right arrow to skip 15 seconds of audio. Select **Scroll** for a continuous section. Page numbers are per section and adapt to text size and window dimensions.

**Follow audio** estimates the current passage using word counts and playback time, highlights the paragraph and turns the page automatically. Turning a page or scrolling manually switches off following while playback continues. Select **Follow audio** to catch up. If the counts match, Pagewave pairs audio chapters with EPUB sections. Otherwise it uses the whole book. You can choose a section, open the three-dot menu and select **Match this section to current chapter** to correct for extra introductions or front matter. Timing can drift, particularly with abridged editions. This reader displays the text and headings, omitting images and publisher layouts.

Choose **Reading appearance** in the reader toolbar to switch between Paper, Sepia and Dark, adjust the side margins or turn off page animations. The reader remembers these settings. Page animations also respect the system preference for reduced motion.

## Bookmarks

Press **Ctrl+B** or use the bookmark button in the player to save the current audio time. Select words in the EPUB first to save that passage. Otherwise Pagewave uses your reading position when turning pages manually, or estimates the passage from audio timing when following playback or when the reader is closed.

Open **Bookmarks** in the book details or **View bookmarks** in the reader menu to add notes, remove bookmarks or return to a passage with playback paused. If you replace or detach the EPUB, the original excerpt and audio timestamp remain available. Bookmarks, ratings, reading preferences and statistics stay on this PC.

## Streaming and offline listening

Open **Connections**. Sign in on this PC. Use an HTTPS server address with any base path, such as `https://example.org/books`. Avoid plain HTTP outside a trusted local network.

- **Audiobookshelf** accepts your server address, username and password. You can also leave the username blank and provide an existing API token. The client uses [Audiobookshelf's JWT login and refresh flow](https://github.com/advplyr/audiobookshelf/discussions/4460).
- **Jellyfin** accepts your server address and Jellyfin username and password. Select a library, then a folder. The server account needs playback permission and separate permission for downloads.
- **Google Drive** requires a Google Cloud project with the [Drive API enabled](https://console.cloud.google.com/apis/library/drive.googleapis.com). Configure the OAuth audience, include your own email as a test user if applicable, and create a **Desktop app** client under [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients). Download the client JSON, choose it inside Pagewave, and finish sign-in in your browser. The app requests read-only Drive access for browsing and streaming existing files. See [Google's desktop sign-in guide](https://developers.google.com/identity/protocols/oauth2/native-app). If you already have a local Drive folder, you can also use **Add folder**.

Choose a title to stream or use **Download** to keep a copy on this PC. Tick multiple files in one folder to combine them as one book in the displayed order. You can download an existing streamed title from its book details. Streaming requires seekable original files in a playable format. Listening progress and shelves are local to this PC. Disconnecting removes saved credentials here. Offline copies remain available.

## Storage and requirements

Local audio stays in its original location. Keep external drives connected while listening. Pagewave reuses `%LOCALAPPDATA%\Bookrest` to retain existing libraries. Back up library.json, Reader, Frames and Downloads while the app is closed. The previous save is library.json.bak. Removing a library entry or detaching an EPUB leaves the cached files on disk. Credentials in Connections are protected with Windows DPAPI for the signed-in Windows user.

## Development

To package a release, set the version fields in `AssemblyInfo.cs` and run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File installer/build.ps1` from the project root. This stages the application separately under `build/package`, prepares a portable [Inno Setup](https://jrsoftware.org/) compiler and verifies the Microsoft bootstrapper's publisher. The installer and SHA-256 file are written to `build/release`. The SDK licence and notices are included with the executable. Keep the same AppId in `installer/Pagewave.iss` for upgrades.

Run `node --test tests/library.test.js` for grouping and position tests. For a muted integration test, run tests/fixtures.ps1, tests/epub.ps1 and build.ps1 with -Test. Run `node tests/services.mjs`, then launch build/preview/Pagewave.exe with the argument `reopen`. Check build/preview/results.txt for PASS and REOPEN PASS. Tests use generated books, mock services and a separate profile under build/preview. The Drive mock supplies a test token without launching Google sign-in.
