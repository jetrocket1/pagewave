# Pagewave

Pagewave is a Windows audiobook player with a virtual bookshelf, an EPUB reader and support for Google Drive, Audiobookshelf and Jellyfin.

## Build and launch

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

## Reading while listening

Open an audiobook and choose **Attach EPUB**. Pick a local, unencrypted EPUB with readable XHTML text. **Read & listen** reopens it later. Use the section menu, text size buttons, and the audio controls at the bottom. Pagewave saves the reading and listening positions separately.

**Follow audio** estimates the current paragraph by the number of words in the text and the playback position. If the counts match, it pairs audio chapters with EPUB sections. Otherwise it uses the whole book. You can choose a section, open the three-dot menu and select **Match this section to current chapter** to correct for extra introductions or front matter. Scrolling switches back to manual reading. Timing can drift, particularly with abridged editions. This reader displays the text and headings, omitting images and publisher layouts.

## Streaming and offline listening

Open **Connections**. Sign in on this PC. Use an HTTPS server address with any base path, such as `https://example.org/books`. Avoid plain HTTP outside a trusted local network.

- **Audiobookshelf** accepts your server address, username and password. You can also leave the username blank and provide an existing API token. The client uses [Audiobookshelf's JWT login and refresh flow](https://github.com/advplyr/audiobookshelf/discussions/4460).
- **Jellyfin** accepts your server address and Jellyfin username and password. Select a library, then a folder. The server account needs playback permission and separate permission for downloads.
- **Google Drive** requires a Google Cloud project with the [Drive API enabled](https://console.cloud.google.com/apis/library/drive.googleapis.com). Configure the OAuth audience, include your own email as a test user if applicable, and create a **Desktop app** client under [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients). Download the client JSON, choose it inside Pagewave, and finish sign-in in your browser. The app requests read-only Drive access for browsing and streaming existing files. See [Google's desktop sign-in guide](https://developers.google.com/identity/protocols/oauth2/native-app). If you already have a local Drive folder, you can also use **Add folder**.

Choose a title to stream or use **Download** to keep a copy on this PC. Tick multiple files in one folder to combine them as one book in the displayed order. You can download an existing streamed title from its book details. Streaming requires seekable original files in a playable format. Listening progress and shelves are local to this PC. Disconnecting removes saved credentials here. Offline copies remain available.

## Storage and requirements

Local audio stays in its original location. Keep external drives connected while listening. Pagewave reuses `%LOCALAPPDATA%\Bookrest` to retain existing libraries. Back up library.json, Reader and Downloads while the app is closed. The previous save is library.json.bak. Removing a library entry or detaching an EPUB leaves the cached files on disk. Credentials in Connections are protected with Windows DPAPI for the signed-in Windows user.

The Windows x64 build uses .NET Framework, Edge WebView2, FFprobe and FFmpeg available on this PC. FFprobe and FFmpeg are external dependencies. A different PC needs them installed on PATH or beside the executable. This build is unsigned.

## Development

Run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File build.ps1` from the project root to rebuild. The script fetches Microsoft's WebView2 SDK from NuGet when absent. The SDK licence and notices are included with the executable.

Run `node --test tests/library.test.js` for grouping and position tests. For a muted integration test, run tests/fixtures.ps1, tests/epub.ps1 and build.ps1 with -Test. Run `node tests/services.mjs`, then launch build/preview/Pagewave.exe with the argument `reopen`. Check build/preview/results.txt for PASS and REOPEN PASS. Tests use generated books, mock services and a separate profile under build/preview. The Drive mock supplies a test token without launching Google sign-in. Close any running copy of Pagewave before testing.
