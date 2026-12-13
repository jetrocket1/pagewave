# Pagewave

Pagewave is a Windows audiobook player with a virtual bookshelf, an EPUB reader and support for Google Drive, Audiobookshelf and Jellyfin.

## Install on Windows

1. Download **Pagewave-1.0.0-Setup-x64.exe** from [GitHub Releases](https://github.com/jetrocket1/pagewave/releases/latest). Sign in with an account that has access to the repository.
2. Close Pagewave if it is running. Open the installer, choose whether to add a desktop shortcut and select **Install**.
3. Open **Pagewave** from the Start menu. If you used the portable build, your shelves and positions carry over on the same Windows account.

The installer targets Windows 10 version 1809 or newer and Windows 11 on x64 with .NET Framework 4.8 or later. It installs for the current user under `%LOCALAPPDATA%\Programs\Pagewave` by default. Keep the PC online if prerequisites are missing. Setup installs [Microsoft's WebView2 Evergreen Runtime](https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution) if needed. If FFmpeg or FFprobe is absent from PATH, Setup downloads [Gyan's FFmpeg 9.1 essentials build](https://github.com/GyanD/codexffmpeg/releases/tag/9.1), verifies its SHA-256 hash and installs both tools privately with Pagewave.

This release is unsigned. Windows may show an unknown-publisher warning. To check the download, run `Get-FileHash .\Pagewave-1.0.0-Setup-x64.exe -Algorithm SHA256` in PowerShell and compare it with the checksum on the release.

For updates, run the newer installer over the same installation. To uninstall, select **Pagewave** in Windows Settings → Apps. Setup leaves your books, progress, cached downloads and saved connections under the original profile path. Disconnect services in the app first if you want to clear their saved sign-ins.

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

## Development

To package a release, set the version fields in `AssemblyInfo.cs` and run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File installer/build.ps1` from the project root. This stages the application separately under `build/package`, prepares a portable [Inno Setup](https://jrsoftware.org/) compiler and verifies the Microsoft bootstrapper's publisher. The installer and SHA-256 file are written to `build/release`. The SDK licence and notices are included with the executable. Keep the same AppId in `installer/Pagewave.iss` for upgrades.

Run `node --test tests/library.test.js` for grouping and position tests. For a muted integration test, run tests/fixtures.ps1, tests/epub.ps1 and build.ps1 with -Test. Run `node tests/services.mjs`, then launch build/preview/Pagewave.exe with the argument `reopen`. Check build/preview/results.txt for PASS and REOPEN PASS. Tests use generated books, mock services and a separate profile under build/preview. The Drive mock supplies a test token without launching Google sign-in.
