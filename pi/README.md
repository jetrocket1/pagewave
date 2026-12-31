# Pagewave Companion for Linux servers

## Companion 26.14.0 · Listening plans and server health

The [26.14 guide](../docs/pagewave-26-14.md) covers travel reserves, private listening plans, shared picks, approval-only Family profiles and playback reports. Use **Admin → Health → Playback** for owner notifications, recording checks, weekly summaries and recovery drills. Test optional [approval rules](../docs/pagewave-26-14.md#2613--control-automatic-decisions) from Requests before saving.

Update the server before the players. Existing accounts and permissions carry forward. Scheduled scans, weekly restore drills, new automation rules, group planning and rolling reserves are opt-in.

## Companion 26.9.1 · Playback and previews

New books and replays enter listening history after 30 seconds of playback. Pauses, loading and jumps do not count. Short sessions on books in progress still save your place.

On iPhone and iPad, eligible books use short audio segments with Smart buffering. The Lock Screen keeps your paused position and speed. See [Data & Streaming](../docs/data-streaming.md#lock-screen-playback-on-iphone-and-ipad).

## Companion 26.9.0 · Private reading lists

In **Library → Audiobooks**, choose **TBR** (to be read) or **Favourites**. Tap the book with a plus or the heart on the shelf, in the player or in **Find a book**. Saving a title doesn’t start a download. A title saved before it reaches your library becomes playable when its title and author match one available recording.

Each signed-in listener has separate lists. The server stores them in the private profile database alongside ratings, in a separate table excluded from shared ratings and recommendations. The lists require profile storage and do not require social permissions.

## Companion 26.8.5

Open **Admin → Downloads → Failed downloads** to see why a transfer failed and which partial files Pagewave kept or removed. The matching Wizarrd tracker preserves files when a download fails. After two minutes the cleanup worker checks for retries, other transfers, open files and library references. Uncertain cases and older failures stay untouched. **Activity → Download cleanup** includes both cancellations and failures.

## Companion 26.8.4

Open **Admin → Activity → Download cleanup** to see what happened after a cancellation. The matching Wizarrd update checks for unused partial files after two minutes. The audit shows the title, time, reason, removal count and allocated space, or why Pagewave kept the files. It leaves older cancellations and completed imports alone. Install the matching Wizarrd modules to enable the worker.

## Companion 26.8.3

Admin tracks Library checks separately from search, transfer and VPN alerts. When a library warning is open, the existing health monitor rechecks it through the signed local bridge every five minutes. A fresh report with no findings records a recovery in Activity. A failed connection keeps the warning open. Once healthy, the monitor stops making these extra requests.

The matching Wizarrd diagnostics update verifies cross-listed editions and import receipts against Audiobookshelf and checks cancelled download folders for leftover files. The diagnostics are read-only. They leave ownership, approvals, transfers and files untouched.

## Companion 26.8.2

Reduced-data playback now skips redundant embedded chapter lookups when converting M4B and M4A recordings. The player still uses the library's chapters. Large constant-rate MP3s use byte ranges to seek within the existing read limit. When bitrate checks on an MP3 over 96 MiB are inconclusive, Pagewave serves the original throughout the track to preserve timing. This may use more mobile data. Recordings, saved progress and quality preferences are unchanged. Existing 26.7 apps can use this server update.

## Companion 26.8.1

This patch fixes starting and resuming long M4B recordings at reduced streaming quality. It also keeps the private health directory restricted when the host already has a media monitor. Existing recordings, progress and quality preferences stay in place.

This server update opens [Pagewave Admin](../docs/pagewave-admin.md) on Overview. Health combines Pagewave connections, Jellyfin playback, torrents, service checks and a day of activity. Activity records server changes, access edits and request decisions. Requests separates approval for manual import from approval to start matching. Existing automatic rules are preserved.

Install the server package while the service is idle. Refresh the browser. Existing 26.7 players can stay in place. The private activity collector (see `media-health/README.md` in the server archive) and [scheduled updates](../docs/pagewave-admin.md#maintenance-windows) are optional host steps. A host with an existing video summary service should use the collector's private-only mode.

## Companion 26.7.0

This build adds streaming position recovery, offline trip checks, optional EPUB passages, phone-assisted TV sign-in, group reminders and an owner-controlled update service. See [the 26.7 guide](../docs/pagewave-26-7.md). Install this release once using the instructions below. To manage future Companion updates from Admin, [enable the updater](../docs/pagewave-26-7.md#enable-updates-from-admin).

## Listening on mobile data in 26.3

Install Companion while the server is idle, then refresh the browser and update your players. Open **Settings → Data & Streaming** to set mobile quality or check the connection. Automatic uses Balanced audio on mobile by default. Use the [streaming guide](https://github.com/jetrocket1/pagewave/blob/v26.7.0/docs/data-streaming.md) to compare data use, prepare offline copies and choose a quality when the browser cannot detect Wi-Fi.

For smaller audiobook and podcast streams, make FFmpeg with the libmp3lame encoder available to the service user. Run `ffmpeg -hide_banner -encoders | grep libmp3lame` to check. Companion converts eligible media on demand and keeps a bounded copy in memory. Your original files stay intact. Without the encoder, players can fall back to the original bitrate.

## Find a book in 26.2

Update Companion and the players together. Reload the browser after updating. [Find a book](https://github.com/jetrocket1/pagewave/blob/v26.7.0/docs/discover.md#find-a-book) groups formats by title and shows catalogue artwork when available. Existing account access, approval settings and the nightly library check stay in place. This interface update requires no changes to the download services.

## Shared audiobook requests

Update Companion and your players. At home, open **Pagewave Admin → Requests → Review requests** and select **Audiobooks** under **Automatic approval**. Existing permissions and daily limits still apply. The server requires a configured search, transfer and import service. **Find a book → Add to library** starts one shared request. **My requests** shows progress and review messages. Offline copies are optional. [See the setup and stages](https://github.com/jetrocket1/pagewave/blob/v26.7.0/docs/discover.md#shared-audiobook-requests).

Companion leaves the optional Wizarrd service and its settings in place. You can update streaming and the players independently. If you also update Wizarrd, use a compatible set of helper modules and back up the originals first. On supported servers the **Check missing narrator or runtime after download** switch allows one exact title and author match to download for [file verification](https://github.com/jetrocket1/pagewave/blob/v26.7.0/docs/discover.md#automatic-recording-checks). Transfers can upload data.

### Check new imports each night

The optional Wizarrd library checker runs at **00:30 Europe/London** and catches up after downtime. It checks new audiobooks and standalone EPUBs for missing fields, cover art and a numbered series. An audiobook and its attached EPUB share one entry. For standalone EPUBs the checker reads the local file’s title, author, publication details, series and designated JPEG or PNG cover. It skips mismatched books and ambiguous series. It preserves existing artwork and populated or locked fields. The first run records a baseline so existing items stay untouched. When upgrading from audio-only checks, the checker records a separate baseline for standalone EPUBs. Keep the existing jobs database when upgrading. The same timer replaces the older five-minute cover check.

The checker uses read-only library requests. A local helper adds missing data to `metadata.json` or a supplemental `metadata.opf` in the verified book directory. It adds `cover.jpg` only when there is no cover. The helper uses a new OPF file when the library watcher would ignore an edit to an existing JSON file. Keep both OPF and local JSON metadata enabled in the library scan settings. Before replacing a JSON file, it keeps a private copy in the checker’s `backups` directory. It skips single-file entries, unsafe paths, conflicting sidecars and unrecognised folder contents. Keep the Audiobookshelf library watcher and local metadata source enabled. Use one library root per library on the Linux host, with the same file identities as the server. The service user needs Docker access, Python 3.10 or newer and permission to write in the book folders.

For a compatible `pagewave-wizarrd` container, back up the current checker and its service units. Before starting, create a private `folders.json` mapping each Audiobookshelf library ID to its absolute host library root. Use the full book root, including any import subfolders. For example, replace both placeholders in `{"LIBRARY_ID": "/srv/books"}` with your own values. No passwords or API keys are needed. Run these commands from the unpacked Companion folder as the service user.

```sh
install -d -m 700 "$HOME/.local/share/pagewave-covers" "$HOME/.config/systemd/user"
install -m 600 folders.json wizarrd/pagewave_covers.py wizarrd/pagewave_sidecars.py "$HOME/.local/share/pagewave-covers/"
install -m 644 wizarrd/pagewave-covers.service wizarrd/pagewave-covers.timer "$HOME/.config/systemd/user/"
systemctl --user daemon-reload
systemctl --user start pagewave-covers.service
systemctl --user enable pagewave-covers.timer
systemctl --user restart pagewave-covers.timer
systemctl --user list-timers pagewave-covers.timer
```

Use `journalctl --user -u pagewave-covers.service -n 20` to check the results. An uncertain write goes to **check** and stays there for inspection. The checker retries a missing catalogue match on up to two more daily runs.

## Updating to Pagewave 26

[Share a device, follow audio on a phone and choose by ear](../docs/shared-reading.md). Install FFmpeg on the server for managed opening samples. The server runs up to two preview decoders at once. For [request tracking and import review](../docs/reading-across-devices.md#admin-review), update any separate Smart Inbox worker before using its new review folders.

Download `Pagewave-26.14.0-Pi.tar.gz` and its matching checksum. Follow the [install steps](#install) below. Back up the existing Companion data and configuration first. Verify the checksum, extract into a fresh directory and use the existing install procedure for your server. The installer restarts Companion, so finish active parties before upgrading. Update the players afterwards.

The server creates the additional tables as needed. Members use **Listen Party → My listening groups** for a persistent group and **Statistics → Privacy** to opt into detailed playback, private recaps, mutual comparisons or monthly leaderboards. Group membership gives no additional access to recordings. The host enables discussion for each live room. Messages, polls and short voice notes expire with the room.

**[Pagewave Offline in v26.2.0](#pagewave-offline)** · Offer offline audiobooks, episodes, EPUBs, comics and manga on personal devices.

**DarkPeers seeding and Admin improvements** · Open [Health → Torrents](../docs/pagewave-admin.md#health) in Pagewave Admin. The optional Linux video collector is under `media-health/` in this archive. Companion does not install or start it automatically.

For [Smart Inbox](https://github.com/jetrocket1/pagewave/blob/v19.4.0/docs/wizarrd.md#smart-inbox), search recovery, System health and approval history on an existing supported Wizarrd setup, use the [combined server upgrade](https://github.com/jetrocket1/pagewave/blob/v15.2.2/docs/reliability.md#upgrade-an-existing-pi). It includes Companion v15.2.2. Install the Companion update below afterwards for [book requests from Home](https://github.com/jetrocket1/pagewave/blob/v19.4.0/docs/friends.md#request-a-book-from-home).

Listen in Safari with Windows switched off. The server serves the Pagewave player and connects to Audiobookshelf on the same server. A cloud with a tick beside Pagewave confirms that Audiobookshelf saved your place. If a save fails, the player shows a retry message. Install the server archive separately to update the version served to Safari.

[All guides](https://github.com/jetrocket1/pagewave/blob/main/docs/README.md) · [Windows sharing](https://github.com/jetrocket1/pagewave/blob/main/docs/connect.md) · [Wizarrd](https://github.com/jetrocket1/pagewave/blob/main/docs/wizarrd.md) · [Sign-in help](#troubleshoot-sign-in)

Open **Library → Genres** to browse your Audiobookshelf genres. The paired owner can use **Pagewave Admin → Library → Genre tags** to add personal genres. For one-off series approvals, use the [combined server installer](https://github.com/jetrocket1/pagewave/blob/main/docs/reliability.md#upgrade-an-existing-pi) before updating Companion separately.

## Alignment progress

Upgrade both Companion and the optional worker from the same package. Rerun the installer in **worker/README.md** with the original paths. Completed chapters stay cached. Wait until a chapter finishes if you want to avoid restarting that chapter.

Open **Pagewave Admin → Processing → CavaAlign** on your home network. Home and linked remote clients no longer show the queue shortcut. Follow audio remains in the reader.

The open view refreshes every 15 seconds. A chapter counts as checked after processing, even when it must keep estimated reading times. Excluded sections such as credits do not count towards the total. Chapter numbers follow the audiobook.

The estimate uses measured audio processing speed and the current order across books. Opening a different pending chapter can change that order. The view withholds estimates while measuring speed, when reports stop or when a retry makes the finish time uncertain. Checking progress never moves a book up the queue.

## Local narration timing

Companion can read timing files created by an optional worker on the same server. Install Companion first. To enable library scanning, extract the server release and follow **worker/README.md** in the package. This requires a local Audiobookshelf SQLite database and a matching read-only view of the audio and EPUB files. Installing Companion alone leaves the worker off.

- On iPhone, tap the cover and enable **Follow audio**. **Synced** and a highlight indicate a timed passage. **Following** uses estimates. Use **Reset correction** if you want automatic timing to take precedence over a manual correction.
- On Windows, open the Audiobookshelf EPUB from its paired book and choose **Follow audio**. Hover over that control to check the timing source. Live captions also use available matches. Enable a Companion connection for that account in Settings.
- On Android and Fire TV, connect to Companion, open the online EPUB and choose **Follow narration**. The control shows **Synced** during a match. Offline reading and local files keep their existing behaviour.
- In Friends on a native app, play the shared title and open its **Read EPUB** action, then choose **Follow audio**. The host must allow EPUBs. If timing is unavailable, use the section controls.

The server processes one chapter at a time. A reader requesting a pending chapter moves it ahead of other waiting work. Abridgements, missing text, PDF attachments, very long unbroken recordings and dramatisations may have no usable alignment. Pagewave does not change the book files or listening progress during processing.

## Read while listening

Open an audiobook in the full player. If Audiobookshelf lists a companion EPUB, tap **Read** below the playback controls or tap the cover. Playback, seeking and speed controls still work while you read.

- New books open with **Following** on. Companion shows one page at a time, using the current playback position. When measured timing is unavailable, it matches unique chapter headings and estimates the rest from text length. Introductions, abridgements and edition differences can cause drift.
- Swipe sideways or tap an arrow to browse without changing playback. This pauses automatic turns. Tap the chapter name to open the contents. To rejoin the narration, tap **Follow audio → Return to audio**.
- For a correction, navigate to the page you hear and tap **Follow audio → Sync this page** when the narration reaches its first line. Use **Following → Reset correction** to remove the alignment, or **Following → Read manually** to stop automatic turns.
- Use **A−** and **A+** to adjust the type. Tap **Cover** to flip back. The browser saves your manual place, text size, following preference and latest correction locally per account and edition. An older saved scrolling place opens in manual mode.
- If the control is missing, check the attachment in Audiobookshelf and reopen the book. Companion reads unencrypted text EPUBs up to 32 MiB with additional limits on expanded text and section size. It skips illustrations, scripts and publisher styling. An unsupported file leaves playback available.
- By default, friends can read attached EPUBs on books tagged **Pagewave Friends**. Removing the tag stops new section requests in this mode. Previously delivered text may remain on the device.
- If **Manage friends** shows whole-library sharing, invited listeners get all current and future audiobooks in the selected Audiobookshelf library, including explicit titles and attached EPUBs. Removing a tag has no effect on access in this mode. New accounts start with separate listening history and stream limits. Each listener should sign in with their own username.

## Pagewave Friends

**Upgrading keeps your current sharing mode.** Open **Pagewave Admin → Listeners → Manage listeners** at home. The message above the invitation form tells you whether you share tagged books or one whole audiobook library. In whole-library mode, new books appear after Audiobookshelf scans them. Refresh the library on each device. Each listener should use a separate account, even when playing the same title.

See [library sharing and setup](https://github.com/jetrocket1/pagewave/blob/v19.4.0/docs/friends.md#library-sharing) before changing access. A host must configure both Companion and Audiobookshelf. Upgrading the server alone does not expand anyone’s access.

For invite-only listening, use the [Friends setup guide](https://github.com/jetrocket1/pagewave/blob/v19.4.0/docs/friends.md). The optional listener binds to loopback on port 46329. Keep the home service on port 46328 private.

## Owner settings

Open **Settings → Pagewave Admin** on the home network, or visit `http://LAN-IP:46328/admin` in your browser. Use the local Audiobookshelf owner paired with Wizarrd. HTTP sends your session unencrypted. Use only a trusted network. The public Friends site does not serve Admin, even for linked owners.

Start with **Needs attention** on Overview. Open **Listeners** for accounts, devices and activity. **Requests** handles approvals. **Downloads** contains Find a book, Missing books, transfers and cleanup. **Smart Inbox** contains file and comic reviews. Use **Library** to edit tags, check series and manage shows and volumes. Open **Processing** for narration matching, **Services** for connection checks and **System** for Server Manager.

Use **Listeners → Listener devices** for sign-ins and **Downloads → Approval history** for search and import decisions. Open **Services → Diagnostics** for service and library warnings. **Library → Book details** searches the full shelf and shows matches in groups of 40. **Refresh** checks the current section immediately.

### Request an ebook or audiobook

On an installation with Friends enabled, open **Discover → Request a book** as the owner, or bookmark `/discover#request` on your linked phone. Enter the title and author, choose **Audiobook**, **Ebook (EPUB)** or **Both formats**, then **Save request**. The list is private to the owner account. No sharing or download starts when you save.

At home, open **Pagewave Admin → Requests → My book requests**. Choose **Find audiobook** or **Find EPUB**, check the edition and confirm the download if available. **Transfers & imports** opens the audiobook queue. Use the EPUB search to check downloads and preview an import. Free editions without a matching audiobook may provide a source link only. Approve only material you have permission to download.

Windows, Android and Fire TV offer a **Pagewave Admin** shortcut in Settings for a connected home owner. Allow Companion access on the trusted network first. Use the address shown on a TV in your phone or computer browser. Sign in separately if prompted.

## Search health

Pagewave 25 ships a faster EPUB catalogue index for both Companion and the optional Wizarrd integration. Companion uses its copy on restart. On a server with the existing Pagewave search integration for Wizarrd 0.15.31, the search module inside Wizarrd is a separate update. Check the host path mounted at `/app/abw/pagewave_epubs.py`. Wait for idle searches and imports. Back up the module and its data, stop only Wizarrd and replace the mounted file with `wizarrd/pagewave_epubs.py` from the verified archive. Preserve ownership and permissions. Restart Wizarrd and verify a search before approving a transfer. If the check fails, stop Wizarrd and restore the previous module. Leave the separate feed collection job unchanged.

If you run a supported Pagewave Wizarrd integration with Companion 12.2 through 13.3.0, use the [combined server update](https://github.com/jetrocket1/pagewave/blob/main/docs/reliability.md#upgrade-an-existing-pi) first. It updates the search service and Companion together. On your home network, open **Pagewave Admin → Downloads → Find a book → EPUBs** as the owner. See the [EPUB setup and review guide](https://github.com/jetrocket1/pagewave/blob/main/docs/wizarrd.md#epub-discovery). The standalone archive updates only Companion.

## Optional audiobook lookup

The owner can choose **Pagewave Admin → Search & sources → Search sources** to compare Wizarrd recordings with I Am Going To Read. The default is Wizarrd only. Shared shelf matching happens locally. Live search sends titles directly from the server to the site, including each eligible series volume. The extra listings are for comparison only. See [Check another source](https://github.com/jetrocket1/pagewave/blob/main/docs/wizarrd.md#check-another-source).

## Shared listening statistics

Companion 8 adds **Statistics** on Home for the account authorised by the Missing books integration. You can use it with the PC off. Sharing requires a trusted local network and starts only when enabled. Sessions are stored separately from sign-in files in a private SQLite database under `~/.local/share/pagewave-companion/statistics-sessions-46328-13378/` with the default ports. Pausing keeps previous history. Use **Statistics → Devices → Erase server history** on Windows to clear that account's shared records. This leaves listening positions and local statistics intact.

## Listener dashboard

On the home network, sign in as the owner and open **Pagewave Admin → Listeners → Listener devices**. The Overview banner shows listening activity from Pagewave Friends streams. Open **Signed-in devices** to sign out an individual session. See the [Friends guide](https://github.com/jetrocket1/pagewave/blob/v19.4.0/docs/friends.md) for the 15-minute recent activity window. For independent connection recovery on a managed Jackett route, use the combined server upgrade linked above.

## Completion and In progress

In **Library → Audiobooks**, tap the calendar beside a book, choose the date and tap **Mark finished**. This moves your position to the end for your account. Tap the calendar again to correct the date later. On Android and Fire TV, select a book in the Audiobookshelf or Pagewave Server library and choose **Mark finished** or **Edit finish date**. Refresh if another device changed your progress. If a connection drops between completion and saving the date, check the book and correct the date if needed.

In Companion, open **… → Remove from Continue** in the player to hide a title from Home and In progress while keeping your place. On Windows, choose **Remove from In progress** in the book menu. With journal sync enabled on the same account, the change follows you across devices. Play the title from the full library to bring it back. On upgrade, Windows sends existing hidden choices once. Existing visibility choices on the server take precedence.

Friends with **Clubs & sharing** can opt in to [Listening now](https://github.com/jetrocket1/pagewave/blob/v19.4.0/docs/friends.md#listening-now) from **My profile**. Owners can also [share their current book](https://github.com/jetrocket1/pagewave/blob/v19.4.0/docs/friends.md#share-as-the-host) under **Settings → My sharing**. Sharing starts off for every account.

## Listen Party

Use [Listen Party](https://github.com/jetrocket1/pagewave/blob/v19.4.0/docs/friends.md#listen-party) on Home to share playback with other eligible listeners. The existing Companion connection handles the room clock. No new network ports, service or database are needed. Wait for parties to finish before restarting Companion.

## Smart Inbox worker

**Upgrade both Companion and the worker for automatic M4B stitching and live progress.** This uses the existing FFmpeg and FFprobe installation with the AAC encoder. The owner can monitor progress on the home network. No change to Wizarrd is needed for a working Smart Inbox installation. Keep the service in the managed directory under `~/.local/share/pagewave-inbox/` so Companion can read its private progress file. See [chapter folders and cleanup](https://github.com/jetrocket1/pagewave/blob/v19.4.0/docs/wizarrd.md#chapter-folders).

For an existing Smart Inbox installation, the archive includes an optional worker update in `wizarrd/pagewave_inbox.py`. The Companion installer leaves this separate service alone. To upgrade a managed worker, check `systemctl --user cat pagewave-inbox` locally for the script path. Wait for checks, imports and cleanups to finish. Stop the user service, back up its script, configuration and queue database, replace the worker script, point the configuration’s `companion` field at the new Companion working directory, then start the user service and verify Smart Inbox shows the worker online. Leave the paths and permissions unchanged.

### Smart Inbox on a larger Linux server

In Pagewave 26, [request review](../docs/reading-across-devices.md#admin-review) needs the updated Smart Inbox worker. Verify the worker version before using the new folders. Older versions can treat them as normal imports. The new worker excludes `Personal` from sharing and holds `Requests` for owner review. Request linking is available for whole-library sharing. The Wizarrd review helper `wizarrd/pagewave_epub_review.py` also needs updating for automatic attachment checks. An older helper leaves the pair for review.

During migration, keep the old worker stopped before giving the new machine write access. Restore the queue, mount the media drives and check the paths in the saved worker configuration. Start Companion and Wizarrd first. Keep the Inbox and its private sibling `.pagewave-staging` on the library filesystem. For mergerfs, use the same merged mount for all three paths and confirm no-replace directory renames and hard links work with a sample import.

To opt in, run the included `wizarrd/install_inbox.py` as the Companion service user with the existing `--inbox`, `--library`, `--database`, `--prefix` and Wizarrd `--data` paths. Add `--server --workers 4` and, if the user's home directory is off the SSD, `--scratch /absolute/private/nvme/path`. Check where that path is mounted **inside the Linux guest** first. The default scratch location is `~/.local/share/pagewave-inbox/scratch`. It must be private to that user. The installer starts the worker. Only use `--allow-existing` for a first installation with files you intend to process.

Verify `systemctl --user status pagewave-inbox`, the online indicator, a sample chapter folder and a matching EPUB. Keep originals until the library copies play and read correctly. To revert to the server profile, wait until all jobs are idle and rerun the installer with the same data paths and no server options.

The worker still waits two minutes for a stable copy. It takes one item at a time, checks approved matches first and waits one second between ready items. When idle it checks for queue changes each second and scans the drive every 15 seconds. EPUBs with a matching audiobook can go ahead of unapproved audio. Uncertain audio matches reach review before decoding. All audio still needs a full decode before import, which can take several minutes for a long book. The worker reports its heartbeat during that check. Cleanup requires separate approval.

## Comics and manga

For an existing comics shelf, install Companion v26.14.0 when idle. The comic scanner runs in Companion. See [automatic comic matching](https://github.com/jetrocket1/pagewave/blob/v19.5.0/docs/guide.md#automatic-comic-matching). Keep reading copies outside shared folders. The shelf is private until you choose **Comics > Inbox > Share with friends** at home. This shares every published volume, including mature material, with all active friends.

Local checks are automatic. To allow public title and number lookups via Apple Books and Open Library, run the following as the Companion service user after setting up comics storage. Write `disabled` instead of `enabled` to turn off external matching. The next new file uses the new setting.

```sh
(umask 077 && printf 'enabled\n' > "$HOME/.config/pagewave-companion/comic-catalogues")
```

## Server Manager

For managed Linux hosts, follow the [recovery and migration guide](https://github.com/jetrocket1/pagewave/blob/v19.4.0/docs/reliability.md#server-manager) after installing Companion. Daily encrypted settings snapshots and adaptive worker limits are optional. Keep a separate copy of the recovery key.

## Install

Version 10 keeps up to seven daily snapshots of Pagewave listening history, ratings and journal databases under the statistics directory on the server. These copies survive changes or erasure of the live databases until they rotate. They contain personal notes. Session credentials, audiobooks, EPUBs and covers are excluded.

Use a Linux server with Python 3.9 or newer, iproute2, systemd user services and a configured Audiobookshelf instance at `http://127.0.0.1:13378`. The installer checks that address before changing anything. No pip packages or changes to the Audiobookshelf container are needed.

1. Put the **Pagewave-26.14.0-Pi.tar.gz** server archive and its matching **.sha256** file in a fresh directory on the server. Check that both came from the same trusted build.
2. In that directory run these commands as your normal user. Replace the example IP with the server's home network address.

```sh
sha256sum -c Pagewave-26.14.0-Pi.tar.gz.sha256
tar -xzf Pagewave-26.14.0-Pi.tar.gz
sh install.sh 192.168.1.50
```

The installer creates a user service called `pagewave-companion` and enables lingering for that user so it runs without an SSH session. If your system requires an administrator to enable lingering, follow the printed command. A DHCP reservation keeps the address stable. Rerun setup after a change of address. Use `systemctl --user status pagewave-companion` to check the service.

## Personalised Home

### Pagewave Offline

Save an audiobook on a personal device before a trip. Open **Downloads** and check that the book plays with your network switched off. The server original stays in your library. Each device stores its own audio and syncs your listening position when you reconnect.

- **Offline reading & podcasts** · At home, open **Pagewave Admin → Listeners → Manage listeners → Enable offline reading & podcasts**. This separate switch starts off. It covers all current and future active friends, limited to the titles they can already read or stream. Server downloads, feed management, unpublished volumes and original file exports retain their own permissions.
- **Reading** · In the shared EPUB reader choose **Save EPUB offline** or **Save offline**. Companion also offers this under book options. Pagewave saves readable text and section headings. Open the copy from Downloads. The last offline section stays on that device. For comics and manga open a published volume, select **Save offline**, then look in Comics → Saved. In Companion use Downloads → Comics & manga when disconnected.
- **Episodes** · Open an episode and choose **Save offline**. In Companion confirm **Download** in Downloads. On Windows reopen Podcasts. On Android and Fire TV choose Downloads → Podcasts. Reconnect and open the relevant shelf to sync podcast or comic progress.
- **Personal devices** · Keep sufficient space free and stay in the app while saving. Refresh online within seven days. An expired EPUB can be saved again from the reader. Browser data can be evicted. Remove saved copies before handing your device to someone else.
- **Listen Party in Companion** · Tap the selected cover or **Choose another audiobook**. Recently played titles come first. Search by title, author or series. Select a result, check the cover, then choose **Create party**.

- **All playable books** · At home, open **Pagewave Admin → Listeners → Manage listeners → Allow all playable audiobooks**. Confirm only if you can let every current and future active friend keep the recordings. New audiobooks qualify as soon as they become playable. Each friend still chooses what to save. Their library filters, account limits and sign-in requirements stay in effect. This switch does not enable podcast downloads, EPUB exports or separate file exports.
- **Individual approvals** · This is the default. To switch back, select **Use individual approvals**. Previous selections are preserved. Under **Automation & offline copies**, select individual titles only if you also want to allow separate browser file exports, including attached text when reading is enabled. Changing permissions cannot recall saved files.
- **Updating** · Install Companion v26.7.0. Install the v26.7.0 Windows and Android or Fire TV updates for offline reading and episodes. Refresh the library and reopen the book after a permission change.
- **Companion** · Use your HTTPS Friends address and **Keep me signed in**. Owners can use a linked personal browser. Open a book, choose **••• → Download for offline listening**, then **Download**. Keep this screen open until the button changes to **Listen**. Find saved books under **Home → Downloads** or reopen the same Home Screen app offline. Safari and the Home Screen app can have separate storage.
- **Windows** · Open an eligible book and select **Download**. Use **Settings → Library & files → Offline downloads** to listen, change the space limit or remove a copy.
- **Android and Fire TV** · Choose **Download** in the player, review the device settings and confirm. Open **Downloads** on the same saved connection. Return to the online library and refresh to sync.

For **Wi-Fi or unmetered Ethernet**, keep the download restriction on. Android and Fire TV accept a wired unmetered connection, including on a TV without Wi-Fi. If a browser cannot detect the connection, check it yourself before confirming. A device storage limit stops new transfers when full. Remove a copy or raise the limit, then retry. For interrupted Pagewave Server transfers, choose **Resume download** in Companion or **Download** again in the other apps. Changed editions can require a fresh download.

Companion keeps a local playback window of up to seven days, bounded by your remembered session. Open **Downloads** online before travelling to renew it. Signing out locks the browser shelf. Remove copies before sharing a device. Browser storage may be reclaimed, and clearing site data also clears unsynced progress. When back online, pause and use **Sync** to check your position. If two devices changed the same book, compare positions before choosing which to keep. Automatic removal of finished copies is optional and starts off disabled.

### Library toolbar

Pagewave starts on Home. Choose Library to return to Audiobooks, Podcasts or Comics. Your account remembers a separate browsing position in each list. Pagewave looks for the same item across screen sizes, or the nearest list position if it disappears. On Fire TV it returns to the matching page. If a section is unavailable you can still browse Audiobooks.

Browsing never starts playback or opens a reader. Search text stays temporary. Update Companion and your apps for cross-device sync. When offline, the last position saved on this device is used.

Sign in to the same Pagewave Server account on each updated device. Change a filter or sort order and reopen the library on your other device. Pagewave remembers Audiobooks, podcast shows, podcast episodes and Comics separately. Each listener has their own settings. Clear a filter or choose the default order to reset that choice.

Search text stays temporary. Only supported controls apply on each device. Windows advanced book filters sync between Windows clients. Source and device-download filters stay local. During an outage, changes are cached and retried when the view reconnects. If two devices change the same setting, the last change received by the server wins. Devices using a standalone local library keep their own settings.

In **Podcasts**, search My shows by title or creator. Choose Episodes or open a show for season and playback filters. In **Comics**, search by title, series or creator and narrow the collection to comics or manga. Use the progress icon for unfinished items and the arrows to change the order. On Fire TV, focus a control with the remote and press Select. Search and filters work on the current library without contacting a catalogue.

In the player, the star opens your rating. Open **… → Transcript** from the cover or EPUB reader to search narration and jump to a passage.

Tap the magnifying glass on **Home** or the search field in **Library → Audiobooks**. Enter a title, author, series or narrator. On a phone, tap **Done** or press Search on the keyboard to keep your results and dismiss the keyboard. The toolbar lets you refresh the library, filter to **In progress**, group by **Series**, browse **Genres** and change the sort order. If your device has download access, **Offline** opens your downloads.

### Group by series

Choose **Series** in the Companion Library or **Group by series** on Android or Fire TV. Your current volume stays on top, and a completed numbered book advances the cover to the next eligible volume. Open the stack to browse in reading order. Single books stay on the shelf. **All stacks** returns you to your previous place.

A new volume may arrive before Series Health assigns its series ID. Pagewave can put it in an existing stack when one series matches its name, author and edition. Distinct series IDs stay separate, even if a filter hides one of them. This temporary match only affects how Pagewave displays and orders books. If a title stays separate, clear filters and check **Settings → Series health** on your home network.

Search your library by title, series, author or narrator. Combine this with a genre or In progress to narrow the results. Stacks count only matching volumes. Select **Clear filters** (Clear on Android) to see all books again. On Fire TV, open **Filters & sort**. Each device remembers the grouping and sort choices for that listener. This view leaves metadata and sharing permissions unchanged.

Open **Home** for your current book, listening progress and time remaining. When nothing is in progress, Pagewave suggests a next volume or a book from your shelf. **Recently added** appears when the server provides dates for new additions. Swipe a row sideways or tap its arrow to browse.

Open **Friends** to edit your profile, check your inbox or visit your shelves. If you have party access, **Listen together** on Home puts **Listen Party** beside **Friends**. Create a room or enter your host’s code to join. **My listening groups** opens shared bookmarks and schedules.

In **Library**, tap a cover or title to open the audiobook. The calendar next to the title lets you mark it finished or change the finish date. Tap a stack in **Series** to see its books.

Recommendations use only the books and progress already available to the signed-in account. Pagewave favours the next available volume after the highest one you finished, then titles by familiar authors or narrators. It never sends your listening history to an external recommendation service. **Refresh library** checks Audiobookshelf for changes from other devices.

## Full-screen listening

The player fills the screen with light drawn from the cover. In Safari, add Pagewave to your Home Screen and open it from the icon for a view without browser controls. On browsers with a full-screen button you can also expand or exit there.

| Gesture | Button alternative |
| --- | --- |
| Swipe up on the mini-player title | Tap the title |
| Swipe down on the cover or top handle | Minimise |
| Swipe left on the cover to go back 15 seconds | Back 15 seconds |
| Swipe right on the cover to go forward 15 seconds | Forward 15 seconds |

Swipes on the cover leave the chapter picker and timeline free for taps and scrubbing. Enable Reduce Motion in your device settings to skip transitions.

## Appearance and the Home fox

Companion starts in **System** mode. It follows your device’s light or dark setting, even while a book is playing. Choose **Settings → Appearance** to switch to **Light** or **Dark**. During playback, open **… → Appearance**. On the sign-in screen, in a guest account, in Admin or in Downloads, tap the half-filled circle.

The choice is shared by listeners using the same browser and server address. The public address and home network address keep separate choices. Choose **System** to follow the device again. Downloaded books and your listening position stay in place.

The Pagewave fox on Home cycles through seven poses. Tap the fox to see the next one. With **Reduce Motion** enabled on your device, the fox stays still until you tap it or return to Home.

## Finding a book

When your account has access, tap **Find a book** on Home to open Discover. Type a title or author to see matches in your library. Tap the magnifying glass or press Enter to search the available catalogues. This sends your search terms to those catalogues.

Use the format controls to narrow the results to audiobooks or EPUBs when both are available. You can play or read a copy you already have. Other editions show the actions available to your account, including requests and edition preferences.

## Using the player

Open **Data & Streaming** for mobile quality, automatic reconnection and Wi-Fi download preferences. The server needs FFmpeg with libmp3lame for the smaller audio streams. [Check compatibility, data use and offline access](https://github.com/jetrocket1/pagewave/blob/v26.7.0/docs/data-streaming.md).

Open a book or tap **Resume listening** on Home. The large centre button plays or pauses. The circular arrows skip by your chosen interval, 15 seconds by default. Drag across the bars to seek within the book. The coloured part shows the position. The bar heights are decorative.

- **Chapters** opens the chapter list. The outer playback buttons step through chapters. For a single chapter, the left button restarts the book.
- **Speed** displays the current rate, such as **1.25×**. Tap the rate below the playback controls to change it.
- **Sleep** pauses playback after the selected number of minutes. If paused, the timer starts when you play. Choose **Off** to cancel. The choice applies to this book until you close it or the timer expires. Your account default stays the same.
- Tap the **bookmark with a plus sign** beside the chapter to save your place with an optional note. Open **… → Bookmarks** to jump to a saved time, edit a note or delete a bookmark. With journal sync enabled, these marks follow you across devices.
- **…** opens book options, including the transcript and available download and progress controls. The star beside it opens your rating.

Choose a speed once while connected. The server saves your solo audiobook speed with your account and keeps it across updates. Open a connected book on Companion, Windows, Android or Fire TV with the same account to pick it up. You can also use **Speed (%)** in My profile. Listen Party follows the room and podcasts keep their own show speeds.

If you have only used an older local setting, choose it again to sync it. If the server is unavailable, local storage can remember the speed on this device. Reconnect before changing the shared setting. Local books and separate Windows profiles keep independent settings.

Hosts can [configure a restricted reader](https://github.com/jetrocket1/pagewave/blob/v19.4.0/docs/podcasts.md#stream-while-the-owner-is-signed-out) so friends can play downloaded episodes while the owner is signed out.

Hosts can optionally [keep the seven newest podcast downloads per show](https://github.com/jetrocket1/pagewave/blob/v19.4.0/docs/podcasts.md#keep-the-newest-seven). This removes older downloads, including saved and unfinished episodes.

The outer times show your position and the length of the book. The centre estimate shows how much listening time remains in the chapter at your current speed. The small cloud tick confirms a successful save. Tap the down arrow at the top left to minimise the player and keep listening while you browse. The mini-player above the bottom tabs shows your chapter and progress. Tap the title to reopen the player, use Play or Pause, or tap **×** to stop and close the book. Playback uses the same audio stream as you move between tabs. Accounts with Missing books access also get Find, Missing and Activity. You can sign out at the top of the library.

<a id="update-an-existing-pi"></a>

## Update an existing server

Pause playback and wait for the save indicator. Use the same server user, address and [install steps](#install) in a fresh directory. The installer keeps the previous managed service definition for rollback if startup fails. Only Companion restarts. Reopen Safari or the Home Screen app. When upgrading from an older version without remembered devices, sign in once to choose whether to stay signed in. Check `/health` for the version you installed. The Windows and Android installers are separate.

With a 26.7 managed installation and a working home Admin page, you can [enable future updates from Admin](../docs/pagewave-26-7.md#enable-updates-from-admin). The first installation still uses the normal server steps.

## Open on iPhone

The listening fox appears in the header and on new Home Screen icons. If an existing shortcut still shows the old logo, open the Companion address in Safari and add the new icon from the Share menu. Check that the new icon opens your library before removing the old shortcut.

1. Join the same trusted home Wi-Fi. In Safari visit the address printed by the installer, for example `http://192.168.1.50:46328/`. The Windows shortcut uses a different address.
2. Use **Share → Add to Home Screen** and enable **Open as Web App** if shown. Open the new icon.
3. Sign in using the same Audiobookshelf account as the other devices. There is no Windows pairing code. Library access follows that account's permissions. Windows-only profiles, restrictions, ratings and journals are separate.

In the player, tap **☆ Rate** by the cover. Slide along the six stars or tap a quarter of a star, check the number and tap **Save**. Six stars means exceptional. To remove a score, tap **Clear** and **Save**. For the authorised Companion account, ratings sync with Windows, Android and Fire TV through the server, even when shared statistics are paused. Other accounts keep browser-local scores. If you see **★ Review**, choose **Keep here** or **Use server**. Clearing browser data removes unsent edits. Keep the server's ratings.sqlite3 file with your private Companion backups.
4. Pick a book and tap Play if Safari asks. Pause and wait for **Saved to Audiobookshelf** before switching. Refresh the other app's library, then open the book. Windows needs Audiobookshelf sync enabled. Use direct Audiobookshelf sign-in on Fire TV or Android.

### Lock-screen playback

After upgrading, close Companion from the app switcher and reopen it from the same Home Screen icon. Start a book, lock the iPhone, pause from the Lock Screen, wait at least five minutes and tap Play there. Safari and the installed app use the iPhone's audio controls directly. A locked resume keeps your place and narration speed. Smart Resume still works when you return in the open app.

With Smart buffering enabled, eligible mobile streams show **Native HLS** in **Data & Streaming**. If Play changes to Pause and the clock stalls, give it a few seconds. Companion checks for actual movement after a Play command and can reopen a frozen track once. If iOS has suspended the app, recovery may have to wait until you unlock. The system chooses the Lock Screen skip buttons and intervals. Open Companion to use your preferred skip interval or change chapters.

If playback still stalls, compare the same book in a regular Safari tab. Note whether playback starts by itself when you unlock, whether you need to tap Play again and how long you paused. Include your iOS version when reporting the issue. Keep passwords, invites and device links private.

### Last streamed

Open **Pagewave Admin → Listeners → Listening activity** at home. The host can see each friend’s last streamed title, cover, position and play time, even after sign-out or a Companion restart. New playback replaces the previous entry. Older entries gain progress when playback resumes. Recent device activity still expires after 15 minutes.

### Friends ratings

Library covers show your personal score and the Friends average. Series stacks combine all shared votes on the volumes in the stack. Choose **Friends · highest rated** in the sort menu. Unrated books appear last.

Tap the star at the top right of the player to see the average for a shared book. [Choose whether to contribute](https://github.com/jetrocket1/pagewave/blob/v19.4.0/docs/friends.md#friends-ratings) for each book or open **Rating sharing** to share new scores automatically and include or withdraw existing votes. Scores start private.

### Keep me signed in

On the HTTPS Friends site, **Keep me signed in** starts ticked for friends. Leave it ticked on your own device to stay signed in for up to 30 days across updates. On a shared device, untick it before signing in. The browser remembers that choice when local storage is available. Temporary sessions end on restart, including those started before the update.

On the home network or when linking an owner browser, choose **Keep me signed in** yourself on a private device. On iPhone, open Pagewave from the same Home Screen icon each time. Safari and the Home Screen app can have separate sessions. **Sign out** removes the current session from the server, including when Audiobookshelf is offline.

The 30 days start at sign-in. Reopening the app does not extend them. Restarting Companion or rebooting the server keeps remembered sessions. You may need to sign in sooner if Audiobookshelf ends your session or the browser clears its cookies. If the server is temporarily offline, wait for it to come back and reload the page.

### Troubleshoot sign-in

1. **Check the address.** Open the server address directly in Safari on home Wi-Fi, including `:46328/`. A six-digit pairing screen belongs to Windows Connect. If Safari opens an old shortcut, try a fresh tab first.
2. **Check the service.** Open `http://192.168.1.50:46328/health` with your own server address. Expect a Pagewave version. If it does not open, check the server address, Wi-Fi and `systemctl --user status pagewave-companion` on the server.
3. **Check the account privately.** Sign in to Audiobookshelf directly on the same network using its usual address, typically port 13378. Use the local Audiobookshelf account. The server login, Wizarrd password and Windows profile PIN are separate. Never post passwords, keys or session cookies in an issue.
4. **If Audiobookshelf works but Companion rejects the same details**, check for a [server update](#install). Older versions can show a password error when Safari blocks a sign-in request. After updating, reload Safari or reopen the same Home Screen icon you used to sign in. A Windows update alone cannot change the server service.
5. **If asked to wait**, leave a full minute before trying again. For a persistent problem report the Companion version, iOS version, whether you used Safari or the Home Screen, and the message shown. Redact personal details.

### Edit a finish date

Tap the calendar beside a completed book in your iPhone Library to edit the date without starting playback. Choose a day and tap **Save date**. Refresh on your other devices signed into the same Audiobookshelf account. Companion checks the current server revision before saving a date and asks you to refresh if it has changed. [Finish date guide](https://github.com/jetrocket1/pagewave/blob/main/docs/guide.md#sync-finish-dates).

### Switch devices

The player reads the latest position when opening a title and sends progress about every five seconds, on pause and on completion. If the network drops, keep the player open and wait for the position to sync before switching devices. A newer position on another device can pause playback or supersede an interrupted save. Reopen the book to check your place. For a longer outage, save an authorized copy in Downloads and run **Check offline files** first.

## Privacy and removal

Use this on a trusted private network only. HTTP sends credentials, cookies and audio unencrypted. Never forward port 46328 to the internet. The service binds to the specified IPv4 address and accepts clients on that subnet. It uses the local Audiobookshelf password login. Companion gives the browser an HTTP-only cookie and never saves your password. Ordinary sessions use a browser session cookie and stay in server memory only. They end on service restart or after 30 days at most.

When you opt in, the server stores your Audiobookshelf user ID, refresh token and expiry in an owner-only folder under `~/.local/share/pagewave-companion/sessions-46328-13378/` for the default ports. It uses a hash of the random cookie as the filename. The files contain usable credentials protected by Linux permissions. Keep them private and exclude them from shared backups. After a restart, Companion checks the saved session with Audiobookshelf before showing your profile. To forget all devices on the server, stop the service, remove the session files in that folder and start the service again.

Stop and disable the service with `systemctl --user disable --now pagewave-companion`. To remove it, delete the unit `~/.config/systemd/user/pagewave-companion.service` and the files under `~/.local/share/pagewave-companion`, then run `systemctl --user daemon-reload`. If lingering was previously off, you may disable it with `loginctl disable-linger "$USER"` after checking no other services depend on it. Your books and progress remain in Audiobookshelf.

## Missing books

Tap **Search series** beside a monitored series in Missing books, or search a title in **Find a book** and tap **Search series** beside the series name. Choose recordings, review the combined size and approve the selection once. Stay on this screen until the summary appears. [Series guide](https://github.com/jetrocket1/pagewave/blob/main/docs/wizarrd.md#search-a-whole-series).

Android and Fire TV v7.20.0 also use this optional integration. Connect directly to Audiobookshelf at `http://PI_IP:13378` on a trusted home network. Select **Find a book** or **Missing books** at the top of Home or Library and confirm the Companion address on port 46328. Each native request sends the current Audiobookshelf access token over unencrypted HTTP. Companion validates it locally and checks the configured account ID and username. No password, refresh token or Wizarrd keys are exchanged between the device and Companion. Disconnect the account or unlink from Missing books to clear consent.

For series results, artwork and edition details on all devices, [update the catalogue module](https://github.com/jetrocket1/pagewave/blob/main/pi/wizarrd/README.md#upgrade-from-713-or-714). Search works without thumbnails if the image service is unavailable.

Optional in 7.11 and later. Streaming works without Wizarrd. To enable approvals, first install the [7.11 Wizarrd modules](https://github.com/jetrocket1/pagewave/blob/main/pi/wizarrd/README.md) on the same server. Use a dedicated restricted API key and the matching Pagewave pairing secret. The bridge connects only to `127.0.0.1:8790`. It will not use administrator credentials or forward arbitrary requests.

**Grant this only to a trusted owner.** Every signed-in session for the selected Audiobookshelf account can search, control transfers and approve downloads and imports for the shared server. Use a private home network. HTTP exposes session cookies to network observers. Never expose Companion to the internet.

As the Linux user running Companion, create a private `~/.config/pagewave-companion` directory with mode 700. Create `missing.json` inside it with mode 600. Use a local private editor. Replace the placeholders below with the stable Audiobookshelf user ID, exact login name, the restricted Wizarrd key and the 64-character pairing secret. Keep this file outside the repository and the web assets.

```json
{
  "owner": "<Audiobookshelf user ID>",
  "username": "<Audiobookshelf username>",
  "api": "<restricted Wizarrd API key>",
  "pair": "<Pagewave pairing secret>"
}
```

Restart with `systemctl --user restart pagewave-companion`. Sign in again. Tap **Find a book** in your library to search by title, author or series, including a series you have never started. For monitored series, tap **Missing books** and choose **Search** beside a volume. Check **Activity** to review an import. [Full instructions](https://github.com/jetrocket1/pagewave/blob/main/docs/wizarrd.md).

If the button is absent, check the file owner, mode, account ID and login name. If the button appears but the list fails, check the local Wizarrd port, service modules, clock and pairing. To disable it, move the configuration out of that directory, restart Companion and revoke its dedicated Wizarrd key.

## From source

Run `python3 -B tests/pi_test.py` for the loopback integration tests and `python3 -B pi/package.py` to build the release in `build/release`. The archive includes only the server service, installer, guide and shared player assets. For the browser regression test, make Playwright available to Node, install its WebKit browser and run `python3 -B tests/pi_test.py --webkit`. It uses a loopback test account. See [testing and releases](https://github.com/jetrocket1/pagewave/blob/main/docs/development.md#pi-companion).
