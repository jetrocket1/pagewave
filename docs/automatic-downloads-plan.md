# Automatic downloads for Pagewave

## Server dashboard

Pagewave v7.5.0 checks three services on the same home server. Open **Settings → Connections → Server dashboard** on Windows as the library owner, **Settings → Server dashboard** on Fire TV, or **Personalise → Server dashboard** on Android.

The dashboard appears for a direct connection to Audiobookshelf at `http://<private IPv4 address>:13378/` on a trusted home network. Connections through a domain name, HTTPS, a reverse proxy path, or Pagewave Connect keep their existing behaviour. Keep HTTPS if you already use it. Local HTTP traffic is unencrypted.

| Service | What the check tells you |
| --- | --- |
| Audiobookshelf · 13378 | **Ready** means the server reports that initial setup is complete. Use library sync to check your individual account. |
| [Pi Companion](../pi/README.md) · 46328 | The running player version. v7.4.0 remains the current Pi package. |
| [AudioBook Wizarrd](https://github.com/moritzfrey95-beep/audiobook-wizarrd) · 8790 | Whether administrator sign-in is enabled. Open the displayed address in a browser to check the library link, series and automation settings. |

Open the dashboard or choose **Check again** to run a fresh read-only check. Pagewave uses the saved host and these three ports. It sends no library credentials and follows no redirects. An unexpected reply means the service did not return the expected status. If a service is unreachable, check the network, port and whether the service is running. Both Companion and Wizarrd are optional.

For a monitoring-only trial, protect Wizarrd with a separate admin password and leave download clients, automatic searches, imports and library folder mounts off. Only link Audiobookshelf when you are comfortable sending series and author names to external catalogues. Use a dedicated account limited to the intended library. Pagewave v7.5.0 does not perform downloads or configure Wizarrd.

## Roadmap

The following examples describe potential future releases.

### What a listener could see

On the Dungeon Crawler Carl series page, choose **Follow series**. If you own volumes 1–8 and a ninth audiobook is announced, the series page shows the audio release date and **Notify me**. When a matching recording is available from a configured source, the owner can review the narrator, edition, language, duration and size before approving it. After Audiobookshelf indexes it, Pagewave shows **Ready to listen**. A device with **Keep the next book offline** enabled can then cache a copy.

Use the existing Series and Downloads screens. Put connection details, storage limits and **Pause automation** under Settings. No extra sidebar item.

## Proposed releases

| Milestone | Scope | Ready when |
| --- | --- | --- |
| v7.6.0 — Watchlist and release calendar | Compare the Audiobookshelf library with audiobook release metadata. Mark missing, announced, ignored and owned editions. Start with Windows and a read-only trial of AudioBook Wizarrd alongside Audiobookshelf. | Owning 1 and 3 flags 2. Owning 1–8 can reveal an announced ninth audiobook. Print-only dates, alternate narrations and box sets never silently become downloads. |
| v7.7.0 — Download requests and imports | Run one queue on the Pi while the PC is off. Let the owner approve a candidate from an authorised source or supply an existing file through an incoming folder. Show progress, review and retry states. | A test book passes validation, lands in its own folder, appears exactly once after a rescan and streams on every client. Existing book IDs, covers, bookmarks and positions remain intact. |
| v7.7.0 — Automation safeguards | Offer **Notify only**, **Ask first** and **Auto-download** per series. Default to notifications. Require an explicit source and edition preferences for unattended downloads. | Only a unique, matching release can proceed. A wrong narrator, incomplete file, uncertain match, duplicate or low disk space pauses the job with a reason. |
| v7.8.0 — Offline next book | Add device-specific caching to Android, Windows and optionally Fire TV. Start with one next volume, Wi-Fi or unmetered connections and a storage cap. Keep browser and Pi Companion streaming for this milestone. | An offline copy plays with the network disconnected. Removing it leaves the server original and progress untouched. Never evict a manual download or unsynced progress. |
| v8.0.0 — Unified server | Manage monitoring, requests and imports on the Pi while the PC is off. | Each client can resume the queue after a restart without duplicating work. |

## Architecture and first trial

- **Audiobookshelf** remains the authority for playable files and listening progress. Keep wishlist records separate until an indexed item ID exists. A library refresh must never mark a missing volume as played.
- **Pi** runs one optional worker for the household. First test the [AudioBook Wizarrd integration](https://github.com/moritzfrey95-beep/audiobook-wizarrd) in a separate test library with downloads disabled. Confirm the Pi architecture, spare disk space, available API operations and permissions. If the API only supports part of the workflow, open Wizarrd for review and let Pagewave detect the import via Audiobookshelf. Avoid two competing schedulers.
- **Sources** supply the audio. Catalogue results are metadata. Start with a folder of owned files and one explicitly configured download provider or client. Never assume a catalogue entry grants access to a recording. Keep download credentials on the Pi. Only the owner can configure sources or approve requests.
- **Import** into staging outside the watched library. Check file integrity, runtime, edition and available space. Deduplicate by library, series, volume and recording ID. Check the library again before moving a complete book into its own new folder. Never replace an existing folder. If indexing fails, retry the scan, not the download.
- **Pagewave clients** can use the existing Windows catalogue refresh and device download paths. Show one notification when an item becomes playable. Respect each listener's library access. A device-specific offline rule must not trigger a second server download.

## First decision

Which source should supply the files? Without one, following series, release alerts and organising existing files can still work. Start with a dry run against one series, then verify a single approved import in a disposable library before enabling any unattended action.

## References

The [developer's update](https://www.reddit.com/r/audiobookshelf/comments/1ym2r3s/audiobook_wizarrd_two_weeks_later_70000_views_100/) and [project documentation](https://github.com/moritzfrey95-beep/audiobook-wizarrd) describe the discovery and import workflow. Pagewave's existing building blocks include [series gaps](../app/discovery.js), [Windows catalogue sync](../app/audiobookshelf.js), [Windows offline copies](../app/connections.js), [Android and Fire TV downloads](../firetv/src/Offline.java) and the [Pi Companion](../pi/README.md).
