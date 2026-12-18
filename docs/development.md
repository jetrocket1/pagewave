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
| Home streaming, pairing and TV browser | [Connect.cs](../Connect.cs), [connect.js](../app/connect.js), [tv.html](../app/tv.html), [tv.js](../app/tv.js) |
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

## Windows performance checks

Run `node tests/performance.mjs` after building with `build.ps1 -Test`. The harness uses synthetic libraries of 34 and 340 books with 54 chapters each in `build/preview/test-perf`. It discards a warm-up run and reports the median of three further runs. Compare builds on the same PC with other test windows closed.

* `launch` measures process start until Home has layout and the player has a timeline. `documentMs` measures the browser's document startup portion.
* `grid`, `search` and `home` time synchronous UI work including a layout read. Search narrows the shelf three times. These measurements exclude later paint and image decoding.
* `ticks` times 80 simulated position updates on Home. `mutations` counts DOM changes during those updates. The harness also checks keyboard access to the last book, filter preservation, backup ordering and the final saved position.

These timings exclude real network latency and vary with hardware and system load. The checks assert correctness without imposing a machine-specific speed threshold.

## Audiobookshelf migration and handoff

Run `node tests/shutdown.mjs` after building the Windows test app. It times the close handler separately from startup and checks the saved library for idle, dirty, in-flight, EPUB, conflicted, failed and stalled progress requests. Each run uses isolated test data and simulated Audiobookshelf replies.

After building the sample fixtures and test app, run `node tests/services.mjs --abs` for migration, sync, conflict resolution, discovery and rollback on a separate sample library. To exercise the Windows → phone → TV → Windows round trip, run `firetv/build.ps1 -Test` and set `PAGEWAVE_TEST_JAVA` to the JDK 17 java.exe path first. Look for `ABS PASS`. The harness runs the shared Android provider on the JVM with a JDK HTTP client for PATCH requests against the same loopback server.

## Pagewave Connect preview

After building the test app and fixtures above, run this separately from the restart checks. It uses an isolated library and a second muted WebView2 browser on loopback. It resets the test library. Check for `CONNECT PASS` in the results.

```powershell
Start-Process -FilePath .\build\preview\Pagewave.exe -WindowStyle Hidden -ArgumentList connect -Wait
Get-Content .\build\preview\results.txt -Tail 3
```

For a [home network trial](connect.md), run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File build.ps1 -ConnectPreview`. This writes to `Pagewave Connect Preview` and uses the normal profile when launched. Sharing requires an explicit start in Settings.

## Build and test Pagewave for Fire TV

Build the Connect preview first. The Android build requires Node.js on PATH. It compiles the Windows illustrations in `app/portraits.js` into Android vector drawables using `firetv/portraits.cjs`. In PowerShell run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File firetv/build.ps1 -Jdk C:\path\to\jdk17 -Sdk C:\path\to\android-sdk`. Install API 35, build tools 35.0.0 and platform tools in that SDK. The local preview environment can omit both parameters when using its build/android folder. The build verifies the signature and alignment before copying the APK and [installer](firetv.md) to Pagewave TV. The same APK runs on Android phones and Fire TV. Keep the signing key and password under firetv/.local private and backed up. Future in-place updates require the same key. Independent builds use their own identity and cannot upgrade official installations.

For client tests, put org.json 20250517 from Maven Central at build/android/json.jar. Run the same build command with -Test to verify the jar and compile the Java test. Set `$env:PAGEWAVE_TEST_JAVA` to the full path of java.exe before running the Connect test above. Look for FIRE TV PASS and CONNECT PASS. The Android app itself uses the system JSON library.

The separate Android emulator fixture sets `$env:PAGEWAVE_TEST_AVD='1'` for the Windows test process with the connect argument. It binds only to loopback on 46327 and accepts the emulator host alias 10.0.2.2. Pair with the temporary code in build/preview/avd-ready.txt. Play the first book past 13 seconds, pause and check for AVD PROGRESS PASS. Write the literal string `stop` without a newline to that file to end the test. For a four-listener picker, also set `PAGEWAVE_TEST_AVD_PROFILES=1`. Leave both variables unset for the normal Connect test.

## Pi Companion

The Pi and Windows share browser assets. Test the Pi server with its own loopback Audiobookshelf fixture. Run these commands at the repository root with Python 3, Node and Playwright available. The WebKit test uses an iPhone viewport and confirms that the browser supplies the exact origin, displays the shelf and keeps the session after reload.

```sh
python3 -B tests/pi_test.py
npx playwright install webkit
python3 -B tests/pi_test.py --webkit
python3 -B pi/package.py
```

Set `PAGEWAVE_BENCH=1` for the `--webkit` run to measure Companion with 340 synthetic books. The test reports the median of five runs in milliseconds for recommendations, Home rendering and a four-step library search. It also checks that Home builds no hidden shelf cards and the final query returns 111 matches. Compare runs on the same machine and WebKit build. These timings exclude network requests and device startup.

On Windows, run `tests/pi_test.py --ui` with Python after the test build and audio fixtures are ready for the mobile playback and position checks. To test packaged assets, set `PAGEWAVE_PI_PACKAGE` to the absolute path of a freshly extracted archive before running the tests again.

Publish both Pi archive and checksum. For a Pi-only release, leave GitHub's **Latest** designation on the Windows release. Windows Updates expects a matching installer on that release.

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

## Listening fox artwork

The [fox SVG](../app/pagewave.svg) is the source for the Windows sidebar, Companion header, Windows and Android app icons and the GitHub banner. Keep its 256-unit viewBox and solid paths with space-separated integer M, L, C and Z commands. After a design change run `powershell.exe -NoProfile -ExecutionPolicy Bypass -File branding.ps1 -Refresh` from the repository root. Commit the updated Companion PNG, generated path data in `app/fox.js` and README banner alongside the SVG. The desktop and Android builds automatically render the remaining icons. The Android notification uses a simplified monochrome book and waveform for system tinting.
