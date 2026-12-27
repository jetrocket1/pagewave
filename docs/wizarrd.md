# Find a missing audiobook with Wizarrd

## BookVault

With the optional server integration enabled, open **Find a book**, select an audiobook and review the source beside each result. **Sources & limits** or **Search health** shows your account ratio and seeding progress on Windows, Companion, Android and Fire TV. You can disable this source in the source manager. Search terms go to the selected sources. Only approve recordings you have permission to download and share. The private tracker is excluded from automatic approvals, including series and friend fulfilment.

Check the [membership rules](https://bookvault.cc/pages/1) before downloading. The current minimum account ratio is 0.4. Downloading more than 10% of a torrent requires at least 72 total hours of seeding. Pagewave rejects approvals if the ratio is too low, unavailable or stale. The monitor checks every ten minutes through the VPN. After twenty minutes without fresh data, check the VPN, Prowlarr and the ratio service.

Pagewave assigns the **BookVault** category, uses a separate staging directory for each recording and verifies explicit limits before starting. The client stops after 76 hours of seeding and keeps the files. Importing the library copy can happen while seeding. Leave the transfer and its originals in place. Paused time does not advance the countdown. The displayed time comes from qBittorrent. **BookVault cleanup stays locked.** The tracker API responses checked so far do not confirm the credited hours for your account on a specific torrent. Neither the local timer nor your account ratio proves that BookVault credited 72 hours. Check your seeding record on BookVault and resume seeding if needed. Pagewave excludes these transfers from cleanup notifications and both individual and batch approval. Other eligible copies can still be reviewed.

### Existing Pagewave Pi setup

Use the [combined v19.4.1 archive](https://github.com/jetrocket1/pagewave/releases/download/v19.4.1/Pagewave-19.4.1-Wizarrd.tar.gz) on an existing compatible installation with a managed Companion, Wizarrd 0.15.31 and the Pagewave VPN. Verify the archive checksum and back up settings first.

Already running v19.4.0 with BookVault configured? From the extracted v19.4.1 folder run `python3 -B upgrade.py --check`, then `python3 -B upgrade.py` when idle. This updates only Wizarrd. The included Companion remains v19.4.0.

For first-time setup follow these steps.

1. In Prowlarr add **BookVault (API)** with your own token, the official HTTPS address and interactive searches only. Leave redirects off. Note its numeric ID. Keep it out of Wizarrd's generic automatic indexer list.
2. In qBittorrent 5.3.1 create **BookVault**. Set ratio and inactive seeding time to Unlimited, total seeding time to 4560 minutes, and the action to Stop. Leave global defaults alone.
3. From the extracted directory run `python3 -B upgrade.py --check`. When idle, run `python3 -B upgrade.py --companion ./companion --ip YOUR_LAN_IP`. Replace the placeholder with the Pi's LAN IPv4 address.
4. As the same Pi user, run `sh install-bookvault.sh INDEXER_ID` using the number from Prowlarr. The helper expects the standard pagewave-wizarrd, pagewave-vpn and pagewave-prowlarr Docker services. It uses the configured token in memory. Keep the user service running across restarts. Restart only Wizarrd when idle to load the new source and check `systemctl --user status pagewave-bookvault.timer`.
5. Check **Find a book → Search health** and your ratio before approving a recording. Downloads and imports are separate actions.

**Using v10?** See [System health, server searches and request history](reliability.md) for the new Pi features and recovery procedures.

[Pagewave](../README.md) · [Printable two-page guide](Pagewave-Missing-Books-Guide.pdf) · [Server setup](../pi/wizarrd/README.md) · [Connection checks](automatic-downloads-plan.md#server-dashboard)

Use **My Library → Series → Missing books** in the **Windows owner profile** or **Missing books** on [iPhone](#on-iphone), [Android or Fire TV](#on-android-and-fire-tv). You can look for a specific volume, follow its download and check the recording before it joins Audiobookshelf. The examples below use a demo library.

**Already paired?** Go straight to [Find the next volume](#find-the-next-volume). If a download is already running, open [Activity](#track-the-download).

## On Android and Fire TV

1. Install [v7.13.0](https://github.com/jetrocket1/pagewave/releases/tag/v7.13.0) or later on the device and [update Companion on the Pi](../pi/README.md#update-an-existing-pi). Enable [Missing books](../pi/README.md#missing-books) for one Audiobookshelf account. The Windows PC can stay off.
2. Sign in directly to Audiobookshelf at `http://PI_IP:13378` using that account. At the top of Home or Library, choose **Missing books** for series or **Find a book** for any title or series (v7.15.0 and later). This option requires a private IPv4 address and the default ports. It is unavailable with Windows pairing, Jellyfin, offline playback, HTTPS and custom server paths.
3. Verify the same Pi address on port 46328 before selecting **Link Companion**. The device sends your current Audiobookshelf access token over unencrypted HTTP. Use this only on a trusted home network. Anyone using the linked account on the TV can approve requests. **Unlink Companion** at the bottom of the list removes this permission on the device.
4. Pick a volume under **Missing** to search for recordings. **Upcoming** is for release dates. For a new series, choose **Find a book** and enter a title, author or series name. On Fire TV move with the direction pad, select with the centre button and press Back to return.
5. Select a recording to compare the edition and size, then **Approve download**. Follow it under **Activity**. **Downloads** on Home holds offline copies on this device. Cancelling a Pi transfer keeps partial files.
6. Select **Review import**, check the destination and any warnings, then **Approve import**. Refresh your library after Audiobookshelf scans. If a request is interrupted, check Activity before submitting it again.

## On iPhone

Open the [Pi Companion](../pi/README.md#missing-books) in Safari or from the Home Screen. Sign in with the authorised Audiobookshelf account and tap **Find a book** for any title or series, or **Missing books** for monitored volumes. **Filter my library** only searches books you already have. The Pi can run this entire workflow with the PC off. Windows Connect pairing does not provide download approvals.

<p>
  <img src="images/iphone-gaps.png" width="31%" alt="Missing and upcoming volumes on iPhone">
  <img src="images/iphone-standalone.png" width="31%" alt="Choosing a standalone edition">
  <img src="images/iphone-review.png" width="31%" alt="Reviewing an import with a runtime warning">
</p>

Use the filter to narrow existing gaps. **Upcoming** lists announcements. **Activity** updates while the panel is open. Pause, resume or cancel a supported transfer there. After **Review import → Approve import**, tap **Library** to reload your shelf. Refresh again if Audiobookshelf is still scanning.

## Check another source

Use the [combined Pi upgrade](reliability.md#upgrade-an-existing-pi) for v13.3.1. Update your apps and reopen Companion.

## Series health

Open **Missing books** on a paired owner device. Choose **Refresh** after changing a series or importing a book. The list combines monitored titles with known catalogue entries for your saved series. A number gap alone cannot identify an edition. If the catalogue has no matching title yet, the gap stays in Series health. Future releases appear under **Upcoming**.

For a series labelled **Not monitored**, use **Search** beside a title to review recordings. Opening the list leaves monitoring, download approvals and imports unchanged. When two reading orders share an edition, search by either series name to find the same result. Update both the app and the [combined Pi integration](reliability.md#upgrade-an-existing-pi) to use this view.

This feature uses the owner account on a paired home Pi with series discovery enabled. The Windows and Android apps use the same trusted Companion connection as shared statistics and genre tags. Keep the home service private. Guest and Friends sessions cannot use this dashboard.

| Device | Open the dashboard |
| --- | --- |
| Windows | My Library → Series → Series health (available in both views) |
| iPhone Companion | Library → Series |
| Android | Library → Browse → Series health |
| Fire TV | Library → Genres / Series → Series health |

Choose a series to see the whole reading order, even when a genre filter hides a volume. In Windows, All books stacks each book once using its primary series. The Series view also includes parent series. A volume can be #1 in one order and #4 in another. Both open the same book and keep the same listening position.

The Pi checks newly indexed books and changed Wizarrd records every minute and refreshes all records after the date changes. It compares Audiobookshelf with locally cached catalogue data. The separate discovery service can still perform catalogue queries when enabled. The new audit writes grouping decisions to the Pagewave database. It leaves Audiobookshelf files, metadata, progress, monitoring and download approvals alone.

- **Scan library** requests a fresh local review. Use **Refresh** to see the latest result. **Apply verified fixes** accepts eligible exact matches from a manual scan. Automatic checks use the same identity, language, author and volume safeguards.
- **Review suggestions** shows uncertain matches, conflicting numbers and unassigned books. Unassigned can mean a genuine standalone. Missing numbers describe gaps in your library and may include volumes that do not exist. No purchases or downloads start here.
- Choose **Use suggestion & lock** after checking the edition, or **Lock series** to keep the current grouping. Mark a confirmed standalone to exclude it. Locks apply to that book on all devices for the owner. If the suggestion is wrong, correct the source metadata in Audiobookshelf, unlock the book and scan again after Wizarrd refreshes.
- **Change history** lists up to 30 changes per book. **Undo** reverses the last grouping decision. Reverting to the original library grouping locks it to prevent the next scan from reapplying the correction. Refresh the other devices to pick up changes.

The index handles numbered subseries, punctuation variants, selected catalogue aliases, fractional numbers and multipart editions. It cannot infer every alias or missing book from a title. Conflicting, unnumbered and special editions can need review. Existing Windows-only overrides may take precedence on that PC.

### Choose sources

Open **Find a book → Sources & limits → Search sources** as the Missing books owner. Select the sources you want, move them with the arrows and choose **Save sources**. On Windows and iPhone, drag the handle. On Android, hold and drag the source name. On Fire TV, use Up and Down beside a source. Keep at least one enabled. Start a fresh search after saving. Old recording choices may expire. The settings apply to the owner's devices, never to Friends.

- **Download** lists torrent indexers already selected in Wizarrd through Prowlarr. Add any authorised indexer there first and check it supports the audiobook category. Pagewave never asks for its password or passkey. Wizarrd still supplies the book catalogue when you disable all recording indexers.
- **Shared shelf** compares against public metadata from [I Am Going To Read](https://iamgoingtoread.web.app/). Matching happens on the Pi.
- **Live listings** sends titles to the same site, including each eligible series volume. New installations keep both comparison sources off. Previously selected sources stay enabled. A background search moved to Wizarrd uses only its recording indexers.
- **Borrow** opens an [OverDrive](https://www.overdrive.com/) search for the title only when you choose it. Check loan availability using your library card. Borrowed recordings stay in the library service. Pagewave cannot confirm availability or import a loan.

Enabled sources run independently, so other results can appear during a timeout or pause. The highest priority active source determines which section appears first. The two comparison sources stay together, in their selected order. Only Wizarrd offers **Review download**. Reordering never submits a download. Each recording keeps its own approval and source limits.

**Test** refreshes the indexer status in Prowlarr or contacts the chosen comparison service. The live test uses *Pride and Prejudice*. A Prowlarr response confirms the manager connection. A real search checks the upstream site. Wait for any cooldown before retrying. Success and mean response time cover up to 50 uncached requests. Comparison history resets when Companion restarts. Download source history and up to 256 author preferences are stored on the Pi, using hashed author names. A confirmed queue action supplies the author preference.

### Find a particular edition

Use the selector by the search field to choose **All**, **Series**, **Narrator** or **ISBN**. All accepts titles or authors. The ISBN option sends the number to [Open Library](https://openlibrary.org/) to resolve a title, then searches for audiobook editions. Always check narrator, language and runtime before choosing one.

If the catalogue returns no results, Pagewave tries common spelling and punctuation variants. Recording searches use at most three terms per indexer. Strong edition matches lead. Among similar scores, Pagewave prefers unabridged M4B, a source previously used for that author and a reliable response history. Priority breaks ties. Similar listings of the same size are grouped for comparison. Your filters still apply.

A sample, missing chapters, an abridged label, a multipart warning or a listed runtime materially shorter than the selected edition can demote a result and exclude it from automatic series approval. Listings often omit duration. Review the downloaded audio in **Activity** for confirmation.

### One-off checks

In **Find a book**, expand **Other source** beside an edition and choose **Check I Am Going To Read**. On Android and Fire TV, use **Search only · I Am Going To Read**. You can do this before starting a recording search or after a timeout. **Back to results** returns to the original list. On Fire TV, use Back.

- **Shared shelf** checks the public listings from [I Am Going To Read](https://iamgoingtoread.web.app/). The Pi keeps display metadata in memory for 15 minutes and matches the title locally. Ebook-only entries are excluded.
- **Send title to live search** sends just that title to the site's search service. Live results may differ from the shelf. The Pi caches them for two minutes. Both requests go directly from the Pi, so the service can see its outbound IP address.
- Check the edition carefully. A matching title, format or file size cannot confirm who narrated it or how long it runs. This source offers no download, import or approval controls. It does not use a Prowlarr download slot.

One-off checks require Pi Companion 12.2 or later and the home account authorised for Missing books. It is unavailable to Friends. If the source times out, go back and try later. A timeout leaves the result unknown.

## Search a whole series

[Pagewave v7.20.0](https://github.com/jetrocket1/pagewave/releases/tag/v7.20.0) adds **Search series** on Windows, iPhone Companion, Android and Fire TV. Use the existing Wizarrd pairing and download permissions.

<p>
  <img src="images/iphone-series.png" width="36%" alt="Choosing a recording for each volume of Amber Coast">
  <img src="images/iphone-series-review.png" width="36%" alt="Reviewing three selected downloads and their combined size">
</p>

1. In **Missing books**, choose **Search series** beside the series name. This searches the full set of missing volumes in that monitored edition, even if you filtered the list. For a new series, use **Find a book**, search by title, author or series and choose **Search series** beside the name. Pagewave searches the catalogue again using that name, skips upcoming and already listed editions and checks the available volumes. The catalogue may omit books. For monitored titles, use Missing books.
2. Keep the screen open. Pagewave searches one edition at a time. Open a volume to compare matches. Check the narrator, listing, source and size. Pick one recording per volume or leave it unselected. Picking another edition of the same numbered volume replaces your choice.
3. Choose **Review**, check the total size and edit your selection if needed. Only approve recordings you have permission to download and share. Torrents can upload while downloading.
4. Choose **Approve downloads** for the selected count. Each approval goes to Wizarrd separately. If a request cannot be confirmed, the remaining approvals stop. Leaving early stops further submissions. Already submitted requests can still finish. Check **Activity** before retrying. Search again if a choice has expired.
5. Check **Activity** for progress and review each import separately. Searching a new series does not turn on monitoring.

### Download a series once

With the [v12.6 combined Pi update](reliability.md#upgrade-an-existing-pi), open **Search series** from **Missing books** or **Find a book**. Wait for the searches to finish. Leave the individual choices unselected to see **Download series once**.

1. Set any format filters. Pagewave picks at most one recording per missing volume. It requires a strong title and author match, narrator evidence, known catalogue runtime and reported seeds. Tied top scores, partial searches and uncertain editions stay out. If no matches qualify, select recordings manually.
2. Choose **Download series once**. Check the list, total size and skipped books. Only approve recordings you have permission to download and share. Torrents can upload while downloading.
3. Choose **Approve once** and keep the screen open until you see the queue summary. Closing stops unsent requests. If a response is lost, check Activity before retrying. Your download limits and source checks still apply.
4. Once queued, the Pi handles each approved recording even if you close Pagewave. It checks the transfer, edition, audio, storage and destination again. A runtime difference greater than 2% or one minute (whichever is greater), a warning or a conflict leaves the book for manual review. The Pi never overwrites an existing book.

The import permission is tied to that transfer and expires after seven days. It does not carry across to replacements, future volumes, other series or anything already staged. Existing monitoring settings are unchanged. Manually chosen downloads still need a separate import approval.

## Recent searches

**Find a book** remembers the last six searches for the signed-in account on this device. Select a term to run it again. Repeated terms move to the front. **Clear history** removes those terms and the saved results on this device. On phones, scroll sideways through recent searches.

Close the window and reopen it to return to the last completed catalogue results during this app session. Reopening the list sends no search. On Windows and iPhone, closing a recording review returns you to the recording list when you reopen it. You always need to review a recording again before approval. On TV, press Back to return to your previous edition in the catalogue.

Only search terms are saved to device storage. Results and approval choices stay in memory. After about ten minutes, or if Wizarrd has retired a choice, search again to refresh it. After restarting the app or reloading the page, select a recent term to fetch fresh results. If browser storage is disabled, recent searches last only until the page closes or reloads.

## Search is busy

On v7.15.1, a busy search retries automatically for about 13 seconds. Choose **Retry search** if the queue stays full. Closing the dialog stops retries. Already accepted searches can still finish on the Pi. Repeating the same search on the same account while it runs reuses the original work. Older results may expire early on a busy server. If a selection expires, search again.

Pagewave never retries an approval automatically. If an approval was interrupted, check **Activity** before trying again. For older servers, [update the Wizarrd approval module](../pi/wizarrd/README.md#upgrade-from-7150).

## Find a book or series

**Search → Find recordings → Review download → Approve download** is the path for a single book. Search looks up editions. Find recordings checks your sources. Review shows the recording, any warnings and the final action. Only approval sends the download. Check **Activity** afterwards for progress and import review.

Use **Sources & limits** for the download allowance, saved recordings and health checks. For a series on Android or Fire TV, choose **Find recordings now** to pick recordings here, or **Search in background on Pi** to review them later.

With v7.15.0 and the [updated Wizarrd catalogue module](../pi/wizarrd/README.md#upgrade-from-713-or-714), you can look up a volume without owning any books in that series. For example, search for **The Stormlight Archive** and look for **The Way of Kings** with **Book 1**. Search the exact series name to put matching results in reading order. For a specific edition, try the book title or author. Results depend on the marketplace and may omit some volumes or numbers.

On Windows, choose **My Library → Find a book** from any library tab in the owner profile. After approval Pagewave opens Activity. The same search is also available under **Missing books** on Windows, iPhone, Android and Fire TV. This needs the matching [7.11 server modules](../pi/wizarrd/README.md#upgrade-from-710). For artwork on all four apps, [upgrade the standalone module](../pi/wizarrd/README.md#upgrade-from-711-or-712) and Pi Companion to v7.13.0.

1. Enter at least two characters of a title, author or series name and tap **Search**. Wizarrd sends the query to its configured Audible catalogue. Recognised bundles are excluded. Searching never starts monitoring or a download.
2. Compare the cover, subtitle, author, narrator, language, runtime and date. Listener ratings and genres appear when supplied by the catalogue. Ratings are separate from your personal Pagewave stars. If artwork is unavailable you can still compare editions and choose a recording. **Already listed** flags a possible duplicate. For a volume already tracked by Wizarrd, check **Missing books**. **Upcoming** cannot be approved yet.
3. Choose **Find recordings** for one edition. The configured sources may have no copies. Check the listing under **Review download** and approve only a recording you have permission to download and share.
4. Check **Activity → Catalogue requests** on any linked device. When verification completes, [review the import](#review-and-import) separately. Closing a dialog after sending an approval does not cancel the server request.

## What you need

| What you want to do | What needs to be running |
| --- | --- |
| Stream books you already own | Audiobookshelf. Wizarrd is optional. |
| See gaps and release dates | An authorised Companion or Windows with Audiobookshelf sync, plus a linked Wizarrd server monitoring that edition of the series. |
| Search and approve a recording | A paired PC or authorised Companion, the Pagewave approval service, a configured source and a download client. |
| Review imports | The import module, access to staging and a separate writable destination watched by Audiobookshelf. |
| Pause, resume or cancel | Windows 7.10 or Companion 7.11 or later and the [matching tracker and cleanup changes](../pi/wizarrd/README.md#upgrade-from-79) for a dedicated qBittorrent 5 client. |

**Server downloads** bring a recording to the Pi. **Offline downloads** copy an existing library book to [Windows](guide.md#offline-downloads) or [Android](firetv.md#offline-listening-on-a-phone). Taking a book offline does not search for a new edition.

## Connect once

1. On Windows, [connect to Audiobookshelf](guide.md#audiobookshelf) and sync the library. This integration expects a private IPv4 address on port 13378, with Wizarrd on the same host on port 8790. Keep these services private. Local HTTP is unencrypted.
2. In **Settings → Connections → Server dashboard**, check both services. A protected Wizarrd server still needs a library connection. In Wizarrd, link a dedicated Audiobookshelf account limited to the intended library. Enable monitoring for the series and confirm it recognises the owned volumes. Author and series names can be sent to external catalogues.
3. In Pagewave, choose **My Library → Series → Missing books → Connect Wizarrd**. Enter the dedicated **Wizarrd series API key**. The Audiobookshelf password and the server's administrator password belong to different sign-ins.
4. To approve downloads, have the server administrator [install the matching modules](../pi/wizarrd/README.md#server-setup). Choose **Pair downloads** and enter the private 64-character pairing key on the PC. If **Search** already appears beside missing books, pairing is complete.

Keep passwords, API keys, pairing secrets, VPN configurations and private server files out of screenshots and issues. You can stop at step 3 for monitoring only.

## Find the next volume

Choose **Refresh**, then **Missing**. Type the series name, author or book title in the search box. Start with the first gap in reading order. **Upcoming** lists later releases. Check **Activity** before searching twice.

![Missing books shows a numbered series and a Search button beside each gap](images/missing-books.png)

In the example, the listener owns book 1. To find book 2, choose **Search** beside *The Midnight Crossing*. The server asks its configured sources for recordings. You can close the dialog and reopen it while the search runs.

## Choose a recording

![Find a recording offers Review for each result, including a strong match and an alternate narration](images/find-recording.png)

1. Compare the title, author, volume, edition, language, narrator and format wherever the listing supplies them. Check whether you want an unabridged reading or a dramatisation.
2. **Strong match** is an estimate. A result labelled “1 of 2” may be only half the audiobook. **Check edition** can reflect a spelling difference or a different book. If uncertain, leave it unapproved.
3. Choose **Review download**. Use **Back to results** (Back on Android and Fire TV) to compare alternatives. Choose **Approve download** once for the specific recording you have permission to download and share. Torrents can upload while downloading.
4. Go to **Activity**. If the confirmation was interrupted, check the queue before trying again.

Results expire after ten minutes. The integration shows single recordings up to 4 GiB with a known size. A catalogue listing does not guarantee an available recording. A partial search means at least one source failed to respond.

## Track the download

![Activity showing progress, transfer speed, estimated time remaining, Pause and Cancel](images/live-download.png)

- **Queued** means the client has the job. **Waiting for peers** means it needs a source. Leave the transfer in place and check again later.
- **Pause** keeps the transfer. **Resume** continues it and restarts the stall timer. The Pi can keep working with the PC off.
- **Cancel** asks for confirmation. **Keep transfer** backs out. Confirming removes the transfer and retains partial files, which still use disk space. The cancellation record prevents automatic retries. A later manual search can start a new transfer.
- **Last known progress** means live data is unavailable. Controls disappear until Pagewave can verify the specific incomplete transfer again.
- At **100%**, wait for **Verifying** to finish. Keep the Windows owner profile open with **Import alerts** enabled to receive a notification. Otherwise check Activity next time you open Pagewave.

## Review and import

Choose **Review import** when it appears. Download approval and import approval are separate decisions on a manual queue.

![Review import shows the destination, file count, runtime warning and approval checkbox](images/review-import.png)

Check the narrator, recording, track count, running time and new folder. In this example the runtime differs by 12 minutes. Choose **Later** to investigate, or acknowledge the warning if you have verified the edition. **Approve import** adds the recording in a new folder. Pagewave cannot override failed checks, replace an existing book or merge folders.

### Background imports on Windows

From v7.24.0, **Approve import** closes the review immediately. Keep listening, browse your library or minimise Pagewave. **Activity** shows **Importing…** while Wizarrd processes one recording at a time.

Leave **Import alerts** on for a completion or problem notice. When Pagewave is in the background, Windows can also show a notification. Choose **View activity** to return to the queue. Keep the owner profile open to receive updates. If you close Pagewave or lose the connection, check Activity before trying again. Pagewave retries status checks without resending your approval.

**Imported · Awaiting sync** means the server has placed the files. Allow Audiobookshelf to scan, then choose **Settings → Connections → Sync now** on Windows. Check **My Library → All books** for a single playable copy. On Android, Fire TV and [iPhone Companion](../pi/README.md#open-on-iphone), refresh the library using the same Audiobookshelf account.

## EPUB discovery

On Windows, Companion, Android or Fire TV, open **Find a book → EPUBs** as the owner at home. Use **Find EPUB** on a catalogue result or in a Windows book’s menu to fill in the title. Shorten a long title or try the author if editions use different subtitles. Listeners with permission can search **Discover**, request a missing EPUB and read accessible copies. Linked owners away from home can save private requests. Managing a download or import requires the authorised home connection.

Use the [combined Pi upgrade](reliability.md#upgrade-an-existing-pi) with the EPUB search task below. Search reads saved library matches from your enabled sources and the Pi’s cached Project Gutenberg and Standard Ebooks feeds. Some feeds cover only recent releases. Unlinked free editions have a source link. They cannot be attached automatically.

For a linked match, choose **Review download**, verify the edition and rights, then approve. Return to **EPUBs → Ready to import** and refresh. Choose **Preview EPUB**, check the text, language and audiobook, then approve the import separately. An existing EPUB is never replaced. Refresh your library after the scan. If a response is interrupted, check the status before pressing approve again.

On Windows open **My Library → Series → Missing books → EPUBs**. This requires pairing and the [optional server task](../pi/wizarrd/README.md#epub-search-task). It checks existing audiobooks once and picks up new downloads, including individual series volumes. It skips books with an attached EPUB. **Refresh** reloads the last report without submitting more searches.

- **View edition** opens a public catalogue page. The server checks the [Project Gutenberg catalogue](https://www.gutenberg.org/ebooks/offline_catalogs.html) and [Standard Ebooks new releases](https://standardebooks.org/feeds) locally. Most modern commercial titles are outside those collections.
- With the [optional catalogue indexers](../pi/wizarrd/README.md#additional-ebook-catalogues), **View edition** also opens Internet Archive records listed with an EPUB, a public-domain or Creative Commons marker and no access restriction. Verify that the file is available and the licence applies before using it.
- **View in store** opens an Apple Books UK listing. Check the edition and language on the listing. The price reflects the last search and may change. These listings are counted separately. A purchase may only work in the store’s reader. Check for an exportable DRM-free EPUB before paying for use with Pagewave.
- Indexer matches can have an unconfirmed format. Only an individually identified, enabled release can offer **Review download**. A listed result is no guarantee of an EPUB.
- **No ebook indexers active** means no configured and enabled source advertises the ebook category. An audiobook-only source won’t be queried for EPUBs. These optional catalogue searches run independently of Prowlarr. The report shows any unavailable sources and when the check ran.

To share a compatible EPUB across devices, place it beside the correct audiobook on your server and let Audiobookshelf scan. Refresh Pagewave and open the book’s reader. An attached EPUB drops out of the search list on the next server check.

## Review an EPUB

In the Windows owner profile, open **Discover → EPUBs**. You can also use **My Library → Series → Missing books → EPUBs**. **Save for later** and **Dismiss** organise individual listings on this PC. Use **Saved** or **Dismissed** to find them again. **Restore** makes a hidden listing visible. These actions leave the Pi alone.

1. Choose **Review download** next to one edition. Compare the title, author, volume and source with your audiobook. Check your permission to use the file. Torrents can upload during transfer and expose your IP address to peers. Only confirm if you have permission to share the file as well.
2. Select **Approve download**. Keep listening or close the page. Reopening the report checks the download on your Pi. The report also updates while open. The file stays outside your library.
3. Choose **Ready to review → Preview EPUB**. Check the language, title and author. Expand **Contents** for up to 100 section headings. Use **Preview a section** to read excerpts from the first eight readable sections. These are text samples from the file. They may include spoilers.
4. If the edition is wrong, choose **Cancel**, then **Discard preview**. This clears Pagewave’s staged copy. It leaves the torrent and its files in the download client. If you want to decide later, just close the preview.
5. If everything matches, tick the confirmation and select **Approve import**. After 15 minutes, reopen the preview to get a fresh approval. The Pi rechecks the destination and previewed file, then adds `Pagewave.epub` beside the audio. Wait for Audiobookshelf to scan, then refresh your library. The next server check removes the matched book from the report.

**Missing a button?** Review requires the [v9.1 server upgrade](../pi/wizarrd/README.md#manual-epub-review), a paired owner and an audiobook already in the connected library. Store links are always view-only. The helper supports one readable, unencrypted text EPUB up to 64 MiB. Folders with existing ebooks, changed audio, links or nested audio tracks are ineligible. If the source changed, refresh before trying again. Check the download client before repeating an unconfirmed request.

## Multipart GraphicAudio books

With the [v7.17.0 Wizarrd add-on](../pi/wizarrd/README.md#graphicaudio-grouping) installed on the server, import each part as its own recording. Check the proposed series and number in **Review import**. It works in either order, even with your PC switched off.

| Catalogue information | What appears after the Audiobookshelf scan |
| --- | --- |
| *Morning Star* listed as *Red Rising*, book 3, with parts 1 and 2 | **Red Rising (GraphicAudio)**, books **3.1** and **3.2** |
| The same parts without a usable series or volume | **Morning Star (GraphicAudio)**, books **1** and **2** |

Look for an explicit GraphicAudio or dramatised adaptation label and a part marker such as “Part 1 of 2” or “2 of 2”. The importer uses each recording’s catalogue entry individually. If the entries disagree, correct the series and number in Audiobookshelf. Track counts, filenames and ordinary unabridged editions do not trigger grouping.

**Automatic playback from v7.18.0** starts the next part on the same device when the last track ends. Both parts must already be available to the current listener. Pagewave checks the GraphicAudio or dramatised label, title, author, series and consecutive part numbers in the titles. It resumes the next part at its saved place. A missing, ambiguous, finished or DNF part is skipped for automatic continuation. Marking a book finished manually does not start playback.

An active sleep timer prevents continuation. On Windows, **Play next automatically** in the play queue controls both features. A matching part takes priority over queued books, then your normal queue resumes. With iPhone or browser Connect, wait for the save to complete. If Safari asks, tap Play.

Each part keeps its own audio and progress. Existing books, replacements and files copied straight into Audiobookshelf are outside this process. Download and import approval rules stay the same.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No shared series | Match the monitored edition with a synced, available Audiobookshelf item. Check series names and numbers in Audiobookshelf. |
| No Search button | Use the Windows owner profile on **Missing**. Check the service version and pairing. A read-only connection supports browsing. |
| No results | Check the source, edition and file size limit. A release date alone does not supply audio. |
| No live progress | Check the client and its network connection. If you use a VPN kill switch, restore that connection before retrying. |
| No Review import button | Wait for verification, then refresh. Check the server for blocked files, a destination conflict or an automatic import already in progress. |
| Imported but missing from Pagewave | Check Audiobookshelf first. Verify its library includes the import folder and the account can see it. Rescan there if necessary, then sync Pagewave. Avoid downloading a second copy. |
| Old cover or series number | Correct the server metadata, then review [Use Audiobookshelf metadata](guide.md#audiobookshelf) before replacing local edits. |

## How the services fit together

Wizarrd tracks the catalogue. An indexer connection such as Jackett or Prowlarr searches configured sources. The download client writes to staging. Wizarrd checks the recording and handles import. Audiobookshelf indexes the library, streams the audio and stores playback progress.

The Windows app does not install those services or configure automatic approval. A server can have its own scheduled policy. Check it before enabling searches, especially for older volumes. For a manual workflow leave automatic search and import disabled. Keep staging outside the watched library and restrict import writes to a separate folder. The [server guide](../pi/wizarrd/README.md) describes version requirements and the limits of the site-specific overlays.

## Download allowance

Open **Find a book → Sources & limits** on Windows, iPhone Companion, Android or Fire TV. The same count appears when you review a recording or a series. Each source has its own allowance, shared across devices and anyone else using that Prowlarr indexer.

![Find a book on Windows showing 16 of 24 downloads available and the next slot](images/allowance.png)

**Next slot** counts down to the next release request leaving the rolling window. For example, a request at 09:15 returns one slot at 09:15 the next day on a daily limit. The count comes from Prowlarr's recorded grabs, so it can change even if a transfer never finishes. Searches use a separate budget. The display refreshes while open and checks again at zero. It never submits a download or import on its own.

If Prowlarr blocks a request before it reaches the download client, Pagewave says so and stops any remaining batch approvals. Review Activity before sending another request. A source can impose additional limits even with local slots left. **No local download limit** means Prowlarr has no configured cap. **Allowance unavailable** means Pagewave could not verify the count.

Update the [Wizarrd integration](../pi/wizarrd/README.md#download-allowance-upgrade) and your apps to v9.4.0. Existing approval permissions still apply.

## Smart Inbox

On a configured home network, copy files to the private **Pagewave Inbox** share. Only add books you want to put in the library. Its existing sharing rules apply, including access for invited listeners on whole-library servers.

1. Drop a complete MP3, M4B, M4A, WAV, FLAC, Ogg or Opus recording at the share root. For a multi-track book, copy one folder per recording with track numbers starting at 1. Keep separate parts and editions in separate folders. Extract archives first.
2. Allow two minutes for copies to settle on the Pi. The optional server profile can start sooner for EPUBs and single M4B or M4A files. Both profiles check the recording, metadata and runtime. The PC can be off.
3. At home, sign in with the owner’s Audiobookshelf account. Open **Find a book → Smart Inbox** beside **Audiobooks** and **EPUBs**. The shortcut stays available after a search. Friends, other listeners and remote connections have no access. On Windows, use the owner profile with Companion linked, or open **Home services → Smart Inbox** and confirm the home connection. Companion, Android and Fire TV also have an owner settings shortcut. Select **Refresh** for the latest state. The apps show in-app updates while active.
4. **Review match** lets you edit the title, author, narrator, series and number before choosing **Approve import**. Split or dramatised editions need review. Use a distinct title for each part and decimal volumes such as 3.1 and 3.2. Approval creates a shared copy after the final checks.
5. **Check files** means the item is held. Inspect the tracks, possible duplicates, permissions or available space, then select **Recheck**. **Dismiss** hides an entry and keeps its files. A changed copy must pass the checks again.
6. **Imported** means a copy was placed in the library. Allow Audiobookshelf to scan, then refresh Pagewave. If necessary, run an Audiobookshelf scan. The originals stay in the Inbox.
7. As soon as Audiobookshelf lists the expected files and the Pi verifies both copies against the import record, **Review cleanup** appears. There is no waiting period for Inbox originals. The download cleanup delay still applies to downloads.
8. Select **Review cleanup** beside one import, or use the button at the top for up to 20 ready imports. Check the destination, file count and size. Expand the file list on Windows or Companion. Choose **Keep originals** to cancel, or **Remove originals** to permanently delete the listed files. Check your backups first.
9. The Pi rechecks each approved import before removal. Refresh to see the result. Unrelated files, folders and library copies stay in place. If an import changes or a check fails, review the status before taking further action. An interrupted batch can finish only partly. Check any remaining originals and private staging files. Never assume every item was removed.

New audio goes under **Author / Series / Number - Title** or **Author / Title**. Automatic matching requires embedded title information, a matching author, a unique matching edition by narrator or edition ID, and close duration. A filename alone needs review. Description, genre and cover availability varies by catalogue. Matching can send titles, authors and edition IDs to the configured catalogue and request cover art. It does not request audio downloads or turn on series monitoring.

Drop an unencrypted EPUB with a matching title and single author for an existing audiobook in its own folder. The worker requires one unambiguous match and no existing ebook. If the audio was just imported, wait for the library scan and recheck the EPUB. The optional alignment service picks up eligible pairs on its normal schedule.

### Chapter folders

With the [v17.7.0 Companion and worker](../pi/README.md#smart-inbox-worker), copy each complete book as one folder. Put all its tracks directly inside that folder. Keep the original files elsewhere until you have listened to the result.

```text
Pagewave Inbox/
  The Wheel of Time/
    The Eye of the World/
      001 - Prologue.mp3
      002 - Chapter 1.mp3
      003 - Chapter 2.mp3
    The Great Hunt/
      001 - Prologue.mp3
      002 - Chapter 1.mp3
```

- Number files in listening order from 1, including introductions. Up to 1,200 files can form a book. Embedded track numbers take priority and must agree with the order. Avoid separate disc subfolders, repeated numbering, conflicting disc or album tags, and multiple editions in one folder. Files loose at the share root are treated separately.
- Compatible AAC-LC tracks in M4A or M4B containers can be combined without re-encoding. Other supported mono and stereo recordings, including MP3s, are converted to AAC. Chapter names come from embedded titles or filenames. Tracks that already contain multiple chapters are held for review. Single audio files stay in their original format.
- **Find a book → Smart Inbox** updates while open. Each bar measures the current step. During encoding, look for the chapter count and estimated time left in that step. Waiting and catalogue operations can show an activity bar until measurable work begins. The stability countdown starts again whenever the worker sees a file change.
- The Pi checks the output audio, duration and chapter markers before publishing. Cleanup requires a matching Audiobookshelf entry, the verified M4B fingerprint, all original fingerprints and explicit approval. Removing originals leaves the M4B in the library. Conversion can be lossy, so keep your own backup if you need the separate tracks.

### Enable the optional worker

Use the [combined upgrade](reliability.md#upgrade-an-existing-pi) first. Install on the same Linux host as the paired single-owner integration. Use the service account with access to the local Audiobookshelf database, library files and Wizarrd data. Install FFmpeg and FFprobe. Start with an empty private directory outside the scanned library on the same volume. Only expose the Inbox to the owner on the LAN. Keep the staging directory, settings and databases private.

Upgrading from v14.9.0? After the combined upgrade, rerun the worker installer below with your existing paths. Keep the same queue and share. Earlier imports can qualify if the worker still has their records and both copies are intact.

From the extracted combined package, substitute the actual host paths. The prefix is the path inside the Audiobookshelf container.

```sh
python3 -B install_inbox.py \
  --inbox "/srv/media/Pagewave Inbox" \
  --library /srv/media/audiobooks \
  --prefix /audiobooks \
  --database /srv/abs/config/absdatabase.sqlite \
  --data /srv/wizarrd/data
```

Check with `systemctl --user status pagewave-inbox.service`. To pause the worker after it finishes an item, use `systemctl --user disable --now pagewave-inbox.service`. A restart sends interrupted work to review. Back up the private `pagewave-inbox` directory under Wizarrd data as well as the media. The worker does not create a network share.


### Server profile for Smart Inbox

On a larger Linux host, add `--server --workers 4` to the installer above. Choose one to four audio jobs. The default server profile uses up to four, plus a separate EPUB queue. The Pi profile remains the default without `--server`.

- Use a private NVMe scratch directory for encoding. The default is `~/.local/share/pagewave-inbox/scratch`. Override it with `--scratch`. Keep the final staging folder on the library volume. The worker checks the staged copy and repeats duplicate checks before publishing one book at a time. Cleanup still requires approval.
- Server mode waits for 15 seconds of stability for EPUBs, 45 seconds for loose M4B or M4A files at the Inbox root and 120 seconds for all other audio, including chapter folders. For slow or interrupted uploads, copy into a hidden folder first, then rename it when complete.
- Audio jobs scale down with processor load, low memory or recent Pagewave playback. Playback signals use only the timestamp of an empty private file. New audio work is limited to one slot for 90 seconds after the latest signal. Running jobs finish normally. When Server Manager monitoring is enabled it also lowers the server worker's CPU budget during playback and restores it when conditions permit. Direct activity outside Pagewave may go undetected.

## Download queue

Open **Missing books → Activity**. A job waiting for a download slot has not started yet. Retrieving metadata means qBittorrent is requesting the file list. Finding peers means it needs another participant to send data. A warning about missing peer discovery means the client reports no tracker or other discovery method. Refresh after changing settings.

### Optional Pi setup

Use a dedicated Pagewave qBittorrent client bound to the VPN on `tun0` with SSRF mitigation enabled. Only use public recordings you are authorised to download and share. Trackers and peers can see the VPN address and recording identifier. Transfers may upload. The setup tool changes queue preferences for this client. It leaves DHT, peer exchange and local discovery unchanged.

After the [combined upgrade](reliability.md#upgrade-an-existing-pi), run the preview in the verified package directory. It needs at least two completed, stopped, public Pagewave transfers with common tracker addresses, or a previously configured private discovery list.

```sh
docker exec -i -e PAGEWAVE_MAINTENANCE=0 pagewave-wizarrd python -B - < queue_setup.py
```

Review the trackers on the completed jobs in your local client. The tool uses only shared UDP announce addresses without credentials or query parameters. It stores them on the Pi. If you trust those endpoints, apply the settings.

```sh
docker exec -i -e PAGEWAVE_MAINTENANCE=0 pagewave-wizarrd python -B - --apply < queue_setup.py
```

The tool backs up the affected settings under the printed directory. It sets three active downloads and tells the client to stop counting slow transfers after 60 seconds under its configured speed thresholds. More than three jobs may be visible. New direct magnets use the approved list when the source provides no matching tracker. No remote tracker is automatically trusted.

To repair existing jobs, pause the selected empty transfers first. Append `--repair BOOK_ID ...` after the Python dash in both commands using the numeric Wizarrd book IDs. Preview first, apply, then resume the selected transfers in Activity. The tool refuses active, automated, nonempty or already tracked jobs. It never cancels, deletes or imports a job. For rollback, restore the previous preferences in qBittorrent and the previous private discovery list if present. Already added trackers remain attached to their individual jobs.

## Direct Jackett

On a supported Pi, the [combined upgrade](reliability.md#upgrade-an-existing-pi) offers an optional direct route for AudioBook Bay via Jackett. The host chooses the route on the Pi. The apps never need Jackett credentials. **Find a book → Search health** shows the route, search and download budgets, recent connection events and pending retries. A local health check does not search an external site.

If Jackett reports releases but Pagewave shows **Invalid source response**, check the Pi integration version. The [v15.2.1 patch](reliability.md#upgrade-an-existing-pi) accepts both forms of Jackett’s local recording link, with or without the final slash. The same source, credential and recording checks apply. Other invalid replies can still trigger this warning.

In v15.2.0 and later, check the status before retrying on Windows, Companion, Android or Fire TV.

| Search health | What to do |
| --- | --- |
| Connection retry | Wait for the countdown. A confirmed Prowlarr connection failure has a 90-second wait from the failure on the configured direct route. Jackett’s own connection failures back off from 90 seconds up to 10 minutes. |
| Ready for a direct search | Prowlarr may still show its own connection pause. Try a normal search once the VPN and source checks are ready. A successful live search confirms recovery. |
| Rate limit | Wait for the source restriction to expire even if local slots remain. |
| Access restricted | Check the source account and permissions. A direct refusal needs host review. |
| Pause unconfirmed | Pagewave could not establish a connection-only cause. It keeps the full pause. |

The Pi checks local failure records for the same indexer and incident. Refreshing the screen does not restart the timer. Prowlarr’s settings and timers stay unchanged.

- Pagewave sends recording searches and approved requests to Jackett on the private Docker network. Prowlarr remains available for other sources. In shared mode it supplies the existing restrictions and history. If those cannot be verified, the operation stops. Pagewave never repeats the same request through a fallback route.
- The direct route counts attempts across devices, with ceilings of 120 searches and 24 recording requests per rolling day or lower configured limits. A failed request can consume a slot. Authentication failures require host review. Source delays and rate limits take priority over local retry timing.
- Recent candidates are reused for up to 15 minutes and confirmed empty results for two minutes. The Pi checks edition scores, duplicates and permissions again. A cached result is not proof that a source is online.
- **Retry when available** queues a single background search. It does not submit an approval. The VPN monitor waits for active transfers and imports. It can ignore an idle missing-files entry only after matching the completed import and checking its separate library files against Audiobookshelf. Ambiguous entries still hold recovery for review. Nothing is deleted automatically.

## Source recovery

A source can be paused with downloads left. The allowance counts downloads in a rolling window. Prowlarr separately pauses failing sources so they have time to recover. A three-hour pause alone does not tell you why the connection failed.

1. In **Find a book**, open **Search health**. Check the VPN, Prowlarr and the individual source. Pagewave can show a reason such as a secure connection reset when the timing and source match a local diagnostic record. A reset does not establish who closed the connection.
2. If a recording search returns no matches because a source failed temporarily, choose **Retry when available**. You can close the app. The Pi remembers up to 12 distinct searches per account for 24 hours.
3. Open **System health → Searches** on any connected device using that account. Choose **Cancel retry** while waiting or open the results after the search runs. If recording choices have expired, search again before approving a download.

The Pi checks the queue about once a minute. It waits at least two minutes and respects source pauses, connection checks and download limits. Once the required sources are ready it runs one queued search at a time against the affected sources. If that attempt fails, check the source before trying again. A sign-in refusal or rate limit needs review. A recovery alert requires a confirmed source response. The end of a countdown alone cannot confirm recovery.

This action only repeats a search. It never replays a download or import approval. Install the [combined Pi update](reliability.md#upgrade-an-existing-pi) for the queue and diagnostics.

## Background searches

In **Find a book**, a catalogue or recording search gets 20 seconds in the foreground. Faster searches open their results as usual. A slower search moves to **Background searches**, so you can look up another title or return to playback. A recording search launched from Missing books is also available from Find a book. Choose **Run in background** to move a search sooner.

- Open **Find a book → Background searches**. Select a title to see the current source checks, or open the finished results. On Windows and iPhone you can also use the in-app alert. A late result leaves your current search alone.
- Early matches are previews. Once the server finishes scoring, select **Review download** to review an eligible recording. Searching never approves a download.
- Open a running search and choose **Cancel search** to stop following that job on the Pi. Cancellation affects other views of the same search. It leaves existing downloads alone.

Keep Pagewave running. If iOS suspends Companion, it checks again when you return. The 20-second handoff keeps the original search ticket and respects the Pi's existing 90-second search limit, source pauses and quotas. Whole-series searches have their own queue and approval screen.

## Search health

Use **Settings → Connections → Search health** on Windows, **Home → Search health** on iPhone, or **Settings → Search health** on Android and Fire TV. You can also open it inside **Find a book**. Install the [8.1 Wizarrd integration](../pi/wizarrd/README.md#search-health-upgrade) and Pi Companion first.

- **Searching Audible** checks book editions. After you choose a title, Pagewave queries recording indexers via Prowlarr. Candidate counts can include duplicates and unsuitable editions. Review becomes available after scoring and filtering finish.
- **Waiting in queue** shows earlier jobs in that queue. Two recording searches can run together. The 90-second limit includes queue time. An upstream request already sent may finish later. Cancel closes the search for everyone following that ticket. It cannot cancel a download.
- **Run in background** moves an individual search into [Background searches](#background-searches) immediately.
- **Retry failed sources** retains previous matches, skips successful indexers and respects cooldowns. For a failed catalogue lookup it retries that lookup. Completed results normally expire after ten minutes and can be removed earlier under load.
- **Search health** shows the response time of Prowlarr’s local status check and recent searches for the paired account. Source times include pacing and repeated queries. A paused source or rate limit needs time to recover. A connection failure alone does not identify the cause. Check the optional VPN health reading and Prowlarr before retrying.

If a single download approval loses its confirmation, Windows and Companion check the receipt and Activity. **Check again** repeats those checks without submitting another approval. A title match can be another edition. Verify it in Activity before deciding whether to make a new request.

Search and retry never approve a recording or import. Check Activity before repeating an approval after losing your connection.

## Discovered series

Use **Missing books → Missing → Review series → View series** on Windows, iPhone Companion, Android or Fire TV. The Discovered series section appears only on the Missing tab when there are suggestions for books in the signed-in library. Clear the filter on Windows or iPhone to see it. Upcoming lists future releases. Activity shows downloads and imports, grouped by their own series where available. Give Audiobookshelf and Wizarrd time to index new imports, then refresh Missing books.

- The Pi checks ungrouped titles against the configured Audible catalogue, including books already on the shelf. It can send edition IDs or title and author. The check runs in the background and caches matches for seven days. Catalogue coverage varies.
- When an owner app checks Activity, it can fill missing series fields using that listener’s Audiobookshelf permissions. An automatic match requires a matching edition ID, title, author, language and a single numbered series confirmed by its volume list. Locked fields and existing conflicting series are left alone. Wizarrd’s Audiobookshelf account can stay read-only.
- For an uncertain match, check the book, author and number under **Review match**. Choose **Save series** only if correct. Closing the screen leaves the suggestion unchanged.
- **Search missing books** opens the usual recording picker. Owned, already listed and upcoming volumes are excluded. Choose recordings individually, approve downloads, then review each import separately.
- **Monitor series** is a separate choice after tagging. A newly discovered series starts with automation off. Once monitored it moves to the standard Missing and Upcoming tabs. This does not enable automatic downloads. Existing Wizarrd rules stay in place.

The [combined Pi upgrade](reliability.md#upgrade-an-existing-pi) needs `--discover` to enable checks. To pause discovery, rename the empty marker `/data/pagewave-reliability/series-enabled` in the Wizarrd container. Restore that filename to resume. Existing tags and monitoring choices remain in place. The Companion-only package cannot install the Wizarrd component.
