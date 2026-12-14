# Building Pagewave

[Project overview](../README.md) · [User guide](guide.md) · [Windows installer](https://github.com/jetrocket1/pagewave/releases/latest)

Pagewave uses a C# Windows Forms host and a local HTML, CSS and JavaScript interface in WebView2. The scripts build a 64-bit Windows executable with the .NET Framework compiler.

## Run from source

Use Windows x64 with .NET Framework 4.8, PowerShell, the Edge WebView2 Runtime, and FFmpeg and FFprobe on PATH. Run commands from the repository root. Close any running portable build before rebuilding it.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File build.ps1
```

The [build script](../build.ps1) downloads the WebView2 SDK from NuGet on the first run and verifies its checksum. Open `Pagewave\Pagewave.exe`. Keep the folder contents together. This build uses your normal Pagewave profile. For experiments with sample books use the separate test build below.

## Find the code

| Area | Files |
| --- | --- |
| Windows shell, library storage and mini player | [Bookrest.cs](../Bookrest.cs) |
| Import, metadata and EPUB extraction | [Audio.cs](../Audio.cs), [Epub.cs](../Epub.cs) |
| Connected libraries, offline downloads and release checks | [Sources.cs](../Sources.cs), [Updates.cs](../Updates.cs) |
| Library, shelves, ratings and bookcase | [app.js](../app/app.js), [library.js](../app/library.js), [bookcase.js](../app/bookcase.js) |
| Player, EPUB, queue, soundscapes and statistics | [player.js](../app/player.js), [reader.js](../app/reader.js), [listen.js](../app/listen.js), [sound.js](../app/sound.js), [features.js](../app/features.js) |

## Test

Use Node.js with the built-in test runner. The tests cover file grouping, series order, listening statistics, passage timing, bookcase layout, appearance preferences and colour contrast.

```powershell
node --test tests/library.test.js tests/appearance.test.js
```

For the Windows integration tests, generate sample audio and an EPUB, then build and run the muted test app. The service test launches a loopback server and uses fake accounts for Audiobookshelf, Jellyfin and Google Drive. It also simulates GitHub releases without installing an update.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tests/fixtures.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tests/epub.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File build.ps1 -Test
node tests/services.mjs
Start-Process -FilePath .\build\preview\Pagewave.exe -ArgumentList reopen -Wait
Start-Process -FilePath .\build\preview\Pagewave.exe -ArgumentList scanOff -Wait
Get-Content .\build\preview\results.txt -Tail 20
```

Check for `PASS`, `STARTUP SCAN PASS`, `REOPEN PASS` and `SCAN OFF PASS`. The test app writes screenshots, results and its isolated profile under `build\preview`. Run the restart checks in order. The first verifies automatic discovery and switches off startup scanning. The second checks that the preference persists and manual scans still work.

## Package a Windows release

1. Set the version in [AssemblyInfo.cs](../AssemblyInfo.cs). Use the matching `vMAJOR.MINOR.PATCH` Git tag. Update the matching-version fixture in [tests/services.mjs](../tests/services.mjs).
2. Check the [installer file list](../installer/Pagewave.iss) for any new runtime files. Keep the same AppId for upgrades. Run the tests above.
3. Build the installer from the release source.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File installer/build.ps1
```

The [packaging script](../installer/build.ps1) stages the app in `build\package`, prepares a portable Inno Setup compiler and verifies the Microsoft WebView2 bootstrapper’s publisher. The SDK licence and notices ship with the executable.

Upload the matching `Pagewave-MAJOR.MINOR.PATCH-Setup-x64.exe` and `.exe.sha256` from `build\release` together. Compare the published file sizes and SHA-256 hashes with your build. The in-app updater checks GitHub’s latest stable release and requires an exact tag and filename match, an uploaded installer no larger than 64 MiB and a SHA-256 digest from GitHub.

Keep personal libraries, downloads, profile backups, OAuth files and credentials out of commits and release assets.

### Optional publisher signing

Use a [publicly trusted code-signing identity](https://learn.microsoft.com/en-us/windows/apps/develop/smart-app-control/code-signing-for-smart-app-control) issued to the publisher. This build path expects an accessible private key through the current user’s Windows Personal certificate store, including a compatible hardware token or key provider. Install the Windows SDK [SignTool](https://learn.microsoft.com/en-us/windows/win32/seccrypto/signtool). Keep private keys and PINs out of this repository.

```powershell
Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Select-Object Subject, Thumbprint, NotAfter
powershell.exe -NoProfile -ExecutionPolicy Bypass -File installer/build.ps1 -RequireSigning -SigningThumbprint YOUR_CERTIFICATE_THUMBPRINT
```

The build signs and timestamps the staged app before packaging, then signs and verifies setup before computing the release checksum. Use `-TimestampUrl` to supply your provider’s RFC 3161 timestamp service. The thumbprint can also be supplied via `PAGEWAVE_SIGNING_THUMBPRINT`. Keep `-RequireSigning` enabled in a signing workflow to fail when the identity is unavailable. Omitting both the identity and the switch produces an unsigned build.
