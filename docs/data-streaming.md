# Data & Streaming

For a first trip, leave **Connection** on **Automatic**, **Mobile data** on **Balanced** and **Wi-Fi only downloads** on. Open a book on Wi-Fi, then switch networks and check that the clock keeps moving. Before a long stretch without signal, save a copy and check it in Downloads.

## Where to find the controls

| Player | Where to look |
| --- | --- |
| Companion, including the iPhone Home Screen app | Open Settings on Home. Shared listeners can use the Data & Streaming shortcut on Home. Downloads also has a shortcut. |
| Android phone and Fire TV | Open Settings on a connected shelf, choose Data & Streaming, then Save. |
| Windows | Open Settings, then Listening, or search for Data & Streaming. The library owner manages the download queue in Downloads. |
| Browser paired directly to a PC | Open Data & Streaming beside Genres. The browser offers buffering, reconnect and playback diagnostics for the original recording. |

## Choose a quality

| Quality | Target audio bitrate | Approximate audio per hour at 1× |
| --- | ---: | ---: |
| Data Saver | 32 kbps | 14.4 MB |
| Balanced | 48 kbps | 21.6 MB |
| High | 64 kbps | 28.8 MB |
| Original | Varies | 57.6 MB for a 128 kbps file |

Data & Streaming shows a 1× comparison and an estimate for your current speed. The player identifies a download or original stream. When the original bitrate is unavailable, the estimate is unknown. These estimates describe an hour of audio. At 1.5× speed, an hour of listening consumes 90 minutes of audio. That comes to about 32.4 MB on Balanced. Covers, searches, syncing, retries, network overhead and buffered audio you skip can add to this. A downloaded copy plays locally, though the app can still sync progress and fetch artwork.

Automatic uses mobile quality on cellular or metered connections and Original on Wi-Fi by default. A weak connection or data-saving signal can temporarily select Data Saver. Some mobile browsers cannot identify the network. Companion uses mobile quality in that case. Choose **Use mobile quality** or **Use Wi-Fi quality** to set the streaming preference yourself. That choice does not authorize automatic downloads.

Pagewave Server can supply smaller versions of eligible audiobooks and podcasts. It keeps the original file and skips conversion when it would increase the size. Direct connections to other services, PC pairing, unsupported files and servers without a working encoder can use the original. The quality setting does not impose a hard data cap.

## Buffering and reconnection

- **Smart buffering** starts with a short request on compatible players and prepares more audio as you listen. Companion's range reader targets about two minutes of listening on Wi-Fi, three on cellular and five on a weak link. At 1.5×, three minutes of listening takes four and a half minutes of audio. The reserve is limited by memory, link speed and the remaining track length. Safari and other native players control their own buffers.
- **Automatic reconnection** retries interrupted transfers and playback while the app is running. Pausing stops playback retries. An unsynced position stays attached to the listener and recording. Reopen the library if another device moved the saved position. Check Downloads for any conflict that needs a choice.
- **Cache cover artwork** allows supported clients to reuse artwork. On mobile, shelf thumbnails are smaller. Disabling the setting limits new caching and leaves existing downloads alone.
- **Connection check** shows recent startup time and buffer pauses where available. **Check speed** requests a 256 KiB sample from your Pagewave Server. It measures the route to this device, including startup latency. It does not run in the background. Wait 20 seconds between checks.

### Lock-screen playback on iPhone and iPad

Safari and the Home Screen app use the system's audio controls. When you resume while locked, the player keeps the paused position and speed. Smart Resume can still rewind a few seconds when you return to a book in the open app. Simply unlocking the screen or regaining signal leaves a paused book paused.

With **Smart buffering** on, eligible mobile-quality books use short audio segments. Look for **Native HLS** in **Data & Streaming** during playback. If the phone rejects a playlist, Companion tries a direct stream of the same recording at the chosen quality. Original quality, saved copies and older servers continue to use direct playback.

The system can suspend a browser while paused. If the clock stays frozen after pressing Play, give the phone a few seconds to reconnect. If necessary, open Companion and tap Play. For a long journey with unreliable coverage, save the book before leaving.

## Save for a trip

1. On a personal device, sign in to the correct listener account and confirm offline permission. Companion needs a remembered session, HTTPS and browser storage for offline playback.
2. Use **Download** for a specific title, or opt in to **Keep current book offline**. **Save next audiobook** looks for an eligible next volume at 90% completion. Automatic saves wait for confirmed unmetered Wi-Fi or Ethernet, even if you allow manual cellular downloads.
3. If the browser cannot tell whether Wi-Fi is connected, confirm it for that manual download. Keep the screen open until saving finishes. Interrupted supported audio downloads retain completed ranges for the same edition. Choose **Resume** to continue an explicitly paused transfer.
4. Check available storage and access expiry before leaving. In Companion, run **Check offline files** and play a few seconds in airplane mode. The audio reserve is temporary. It cannot replace a complete download for a long outage.

## Server requirements

The Companion service uses FFmpeg with the libmp3lame encoder on its executable path. It produces mono 24 kHz MP3 in one-minute segments on demand. A bounded 64 MiB memory cache holds recently used segments and up to two encoders can run at once. It never rewrites the library or saves a second permanent copy. Original audio remains available without conversion.

Native HLS divides those same cached minutes into roughly six-second pieces. Each request checks the current login, book access and recording version. Playlists contain relative paths and no access tokens. Both native and direct playback can reopen the same recording after a service restart if the remembered login is still valid. A replaced recording requires reopening the book from the library.

An existing authorized remote Pagewave Server connection is still required away from home. Local-only addresses and Windows Connect keep their existing reachability. For a useful check, compare the same book on home Wi-Fi and cellular, with a normal seek and a brief interruption on each.
