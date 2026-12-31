# Pagewave Admin

Pagewave moves server tasks into a single responsive dashboard. After installing Companion, open **Settings → Pagewave Admin** from the home connection or bookmark `http://LAN-IP:46328/admin` on a trusted device. Replace LAN-IP with the address of the Linux guest running Companion. Use the paired Audiobookshelf owner account. On Fire TV, enter the displayed address on your phone.

Listening, reading, personal preferences, statistics, Friends, Listen Party and listener requests stay in the apps. The public Friends address always opens the listening experience, even for a linked owner at home. CavaAlign continues to provide timing to readers when available. Opening the dashboard does not start the worker.

Companion 26.8 opens on **Overview**. Use the appearance button beside the Pagewave fox to follow the device, choose light or choose dark. The same preference applies to Companion. The 26.7 listener apps remain compatible.

## Daily checks

1. **Listener banner** on Overview opens in **Auto**. Live streams take priority. When nobody is streaming, the banner shows the last book, cover, time and available progress for each friend with listening history. The rows stack vertically. An initial appears when artwork is unavailable. Choose **Recent** to see who listened earlier while others are playing, or **Active** to stay on live streams. Recent excludes people streaming now. The number beside Active counts each friend once, even on multiple devices. Your selection stays in place through dashboard updates. Choose **Auto** to resume automatic switching. For access controls, open **Listeners → Listener devices**. There you can review signed-in devices and sign-in history, end sessions or lock remote access. This owner dashboard is separate from voluntary sharing between listeners.
2. **Needs attention** collects pending friend requests, Smart Inbox reviews, ready imports, download cleanup and reported issues. Open a row for details. Existing approval and verification rules still apply.
3. **Server health** summarises the configured services. Use **Refresh** after correcting an issue. With Overview visible, the listener summary refreshes about every 20 seconds and the slower checks about every two minutes. Polling pauses in hidden tabs and open tools.

On a wide desktop, the listener banner spans the page above two columns for the review queue and service health. Use the sidebar to open tools. On a phone or in a narrow window, sections stack in one column. Use the menu button on phones.

| Section | Common tasks |
| --- | --- |
| Listeners | Invite, suspend, set permissions, check sign-ins under Listener devices, link or revoke owner devices |
| Listen Parties | See live rooms and recent sessions |
| Requests | Review shared requests, set automatic approval or open your own requests |
| Downloads | Find a book or EPUB, browse series gaps, check transfers and cleanup, see searches and imports in Approval history |
| Smart Inbox | Open Review Smart Inbox for audio and EPUBs, or Comic imports for comics and manga |
| Library | Inspect possible duplicates by title and author, correct titles, manage series, genre tags, podcasts and comics |
| Processing | Follow transcription, CavaAlign and import jobs |
| Health | See Pagewave and Jellyfin sessions, transfers, recent activity, service checks and storage |
| Activity | Search recent changes by name, book, request number or event and open the relevant request history |
| Backup & recovery | Check backup jobs, warnings and the most recent verification if the host publishes a report |
| Search & sources | Open Diagnostics for service and library warnings, check search health and manage sources |
| System | Open Server Manager for backups, restore checks and hardware, check the installed version and open release notes |

The menu groups sections under **People**, **Library** and **Server**. Escape closes the phone menu. **Refresh** checks the current section immediately. Switching sections reuses recent results in memory. Signing out clears them. An access denial during a dashboard refresh clears the dashboard and prompts you to sign in with the local owner account.

**Needs attention** combines Smart Inbox items into one row. If a queue is too large to display in full, open the row to check the remaining items. **Download cleanup** remains available under Downloads.

**Requests → Review requests** controls [automatic approval](discover.md#host-setup). Choose **Audiobooks** for eligible new audiobook requests. Follow the five stages on each card, check a held transfer before retrying and verify the library link before marking a manual import available.

**Requests → My book requests** opens your own queue. When sharing is enabled, **Private list** keeps reminders separate. **Downloads → Find a book** opens the catalogue. On an approved manual request, **Find a book** fills in the title for you.

In **Library → Book details**, search by title, author or series across the full shelf. The first 40 matches appear immediately. Choose **Show more books** for the next 40. **Possible duplicates** matches the same title and author after ignoring case and extra spaces.

In **System → Server Manager**, check the verification result for the current backup before relying on it. A failed repeat verification clears the previous successful result. Keep the backup key private and preserve a separate copy of the media.

## Health

Open **Health** from the navigation menu or use the three live shortcuts on Overview. The old `/admin#media` bookmark still works. Opening Health reads status only. It never starts a download, retries a search or resets a cooldown.

| View | What to look for |
| --- | --- |
| Connections | Filter by service, person, title, device or playback state. Pagewave counts valid signed-in devices separately from active playback. A stream without a recent playback signal is labelled Streaming. Paused devices remain for up to 15 minutes. Jellyfin shows sessions seen within five minutes and identifies direct playback and transcodes. |
| Torrents | Filter by name or state. Download and upload rates are live totals. Errors and stalled downloads come first. Complete transfers waiting for peers count as seeding. Use Transfers & imports for Pagewave's own download and verification process. |
| Services & storage | Review failing checks, when a change was first observed, the suggested next step, recent recoveries, server capacity, VPNs, video sources and queues. Select View history for the service timeline. |
| Playback | Compare anonymous playback totals, investigate a report a listener chose to send, recheck a recording and read the weekly summary. [Playback guide](pagewave-26-14.md#check-a-recording-as-the-owner) |

From home, expand **Health → Playback → Schedule and recovery checks** to enable overnight checks or an isolated weekly test restore. Both start off. See [Health and recovery](pagewave-26-14.md#health-and-recovery) for timing, storage forecasts and the staged recovery procedure.

Pagewave reads the local collector. For setup and supported modes, see `media-health/README.md` in the Companion server archive. On a host with an existing summary writer, use the private-only drop-in. Private samples expire after 100 seconds. If a service is missing, check the sample time and the collector before assuming nobody is using it. Up to 100 Pagewave sessions, 80 Jellyfin sessions and 120 transfers appear in the lists. Totals include the full sample.

Only authenticated Admin requests receive the new live details. The collector excludes IP addresses, device nicknames, tracker URLs, paths and keys from its output. The private file contains names and titles and must stay outside shared dashboards. The history monitor stores five-minute peaks sampled once a minute, with one day of numeric history and the most recent 200 service changes within seven days. The file is under `~/.local/share/pagewave-companion/health/`. It contains no names, titles or device IDs. Charts show either the last hour or 24 hours. Gaps mean a reading was unavailable.

Video searches count answered queries, including zero matches. Response times average successful queries. The view covers the latest 500 history events in 24 hours and flags shorter samples. Video queues include items awaiting import. A plus sign marks a partial count above 100 items. Quick Sync measures video engine activity across the VM, so direct playback can show zero.

## Following a change

Use **Activity** for service changes, account edits, sign-ins, book decisions, updates and recorded backups. Times use the device's local clock. Choose a category and search for a name, title or `#` followed by a request number. A **History** button opens the matching request in the full review tool. Account changes show changed settings and before-and-after values or rule counts. Secrets and individual library keys stay out of these summaries.

This is a recent operations view. It draws on the existing last 200 account records, up to 250 request events and 100 new requests, 64 update stages, service changes and the host's backup report. A request card shows up to 24 recent events plus its creation. A newly installed monitor cannot reconstruct earlier service outages.

## Failed and cancelled downloads

Open **Downloads → Failed downloads** or **Downloads → Cancelled downloads**. In **Activity**, select **Download cleanup** to see both together. Search the most recent 100 checks by book or reason. Each entry shows the local time, what ended the transfer and what happened to its files.

Pagewave waits two minutes, then checks for unused partial files on the next maintenance pass, usually within a minute. A successful entry lists the file count and the disk space those files occupied. **Files kept** explains why the files stayed. A client outage or busy service can trigger up to three more safety checks. These checks never restart the download or repeat an interrupted deletion.

For a failed download, Pagewave also checks automatic searches, pending approvals, replacement attempts and other transfers for the same book or recording. If a retry is possible or its status is uncertain, Pagewave keeps the files. A download that disappeared from the client has no verifiable file list and stays untouched. A source that disappears before a transfer starts gets a log entry only.

Only new Pagewave qBittorrent failures and cancellations with a matching receipt qualify. Older jobs, private tracker holds, shared or open files, active transfers and library copies stay in place. Completed duplicate copies still need explicit approval under **Downloads → Download cleanup**.

## Listeners and approvals

Use **Manage listeners → Invite a listener → Family** for an approved-books-only profile. Preview the exact shelf before confirming. Existing profiles keep their permissions. [Family and group settings](pagewave-26-14.md#2614--together-and-family)

Under **Requests → Approval rules**, test the draft against recent requests before saving. The preview explains which requests would need review. It does not start searches or transfers. [Rules and safeguards](pagewave-26-14.md#2613--control-automatic-decisions)

1. Open **Listeners** and filter by role, invitation, access state, signed-in devices or access ending within a week. Expand a listener to check permissions, expiry, request allowance and devices. **Manage access** opens that person's settings. **Listener devices** shows just that person's sessions. **Show everyone** restores the full list and global controls.
2. **Invite a listener** opens the new account form and the existing-user option. Share any invitation privately. Check the guest preview before saving guest access. The editor checks for concurrent changes when saving, suspending, restoring or revoking access. If it cannot confirm the change, reopen the listener and review the latest settings.
3. **Requests** puts pending decisions first, oldest first. Check the requester, votes, edition, instructions and recent history. **Approve & fulfil** starts matching for an eligible audiobook. **Approve manually** changes the status and leaves the import to you. **Decline** closes the request for every voter. Confirm the action and optionally select an internal reason or add a separate message for requesters.
4. A changed request needs a fresh review. A previously submitted transfer, uncertain receipt or Smart Inbox match goes through **Inspect request**. Check the receipt before retrying. Verify the library link before marking a manual import available. **Approval settings** retains the existing individual, audiobook and eligible free EPUB rules. Opening this screen changes no rules.

## Maintenance windows

Open **System** on the home connection. Review the installed server version, activity, backup verification, free space and any blockers. **Check for updates** reads the published release. An available, verified server package offers **Install when idle** or **Choose a maintenance window**. A one-off window uses the device's local clock, shows the time zone and must finish within seven days. You can cancel before the updater claims the job. If the window closes while waiting, the server keeps running its installed version.

Pagewave checks for playback, open parties, imports, storage, backup status and conflicting jobs. Unknown worker state blocks a restart. A verified independent speech service can stay running. A confirmed external audiobook transfer with an existing tracking receipt can resume monitoring after the restart. The updater samples activity twice, checks the release and package, makes a profile backup and checks activity again immediately before switching. If the new service fails its health checks, the updater attempts to restore the previous unit and verifies it. Check **System → Update history** for the outcome. Manual changes to the service can require host intervention.

The independent update service is optional. After updating from 26.7, run the following as the normal Companion service user to enable the new window support. Finish or cancel any earlier job first. Use the installed directory, with no release in progress.

```sh
cd "$(systemctl --user show pagewave-companion.service -p WorkingDirectory --value)" &&
python3 -B update_agent.py enable
systemctl --user status pagewave-update.service
```

Refresh System. The previous updater supports idle installation but cannot read maintenance windows. A Companion upgrade leaves the standalone worker, collector and listener apps in place. See also the [original updater and recovery instructions](pagewave-26-7.md#enable-updates-from-admin).

Duplicate suggestions do not merge or delete files. Editing a title requires a root owner, a matching current title and unlocked metadata. Check edition differences before editing. Host updates, disk management and VM controls stay in Proxmox. Pagewave does not need a Proxmox token.

## Migration day

- [ ] Keep the Pi available for rollback. Take a fresh settings and profiles backup with Server Manager and verify it. Preserve the existing server keys, user IDs, private configuration and data paths. Settings backups exclude media. Check the separate media drives and mount points before enabling scans.
- [ ] Create a private Linux VM or container with Python 3.9 or newer, systemd user services, a stable LAN IPv4 and the required media mounts. Put Companion where it can reach the initialised Audiobookshelf service at `http://127.0.0.1:13378/status`. Confirm the existing Wizarrd integration and owner pairing are present. Installing Companion alone does not set up the rest of the services.
- [ ] In a disposable Linux test environment with the source tree and test dependencies, run `python3 tests/server_recovery.py` and `python3 tests/comics_test.py`. Check restore validation, ownership and symlink handling before cutover.
- [ ] Check the Companion archive with `sha256sum -c Pagewave-21.7.4-Pi.tar.gz.sha256` in its download directory. Extract it into an empty folder. Run `sh install.sh LAN-IP` from the extracted folder as the normal service user, substituting the guest address. Do not install on the Proxmox host.
- [ ] Test in isolation first. Keep scheduled imports, cleanup and monitoring off on the new guest while the Pi is active. Verify the staged restore and the expected media counts. Check the owner's dashboard, browser sign-out and listener playback. Confirm friends and linked remote owners cannot open Admin. An unavailable queue requires investigation.
- [ ] Keep TCP 46328 private. Local HTTP is unencrypted. Never forward it, Proxmox management or the underlying services to the internet. Only the separate Friends listener on loopback port 46329 belongs behind the existing HTTPS proxy.
- [ ] Wait for idle playback and jobs. Stop the old writers, capture final state, restore it, then start one set of services. Check progress, requests, health, media and the Friends endpoint before switching clients. Install the Windows and Android builds after confirming the server version. Keep existing signing identities for in-place updates.
- [ ] If checks fail, stop the new writers and return traffic to the Pi. Reconcile any changes made since cutover before resuming writes. Keep the old data intact until verification is complete.

## Contract for future clients

Use the existing authenticated LAN Companion connection. The home owner receives `adminPath` set to exactly `/admin` from `/profiles` or the native `homeSettings` action on `/native-journey`. Suppress the entry for other accounts, remote connections, untrusted networks or absent capabilities. Open only that fixed path on the already trusted home origin. Never include tokens, usernames or credentials in the URL. The browser uses its own session. Clear the capability on disconnect, profile switch or failed verification.

The server checks authorisation again. The public listener rejects Admin routes. New management tools belong on the private dashboard with server-side permission checks. Keep personal actions in clients and test both owner and listener flows before adding a new client.

## Audio processing

Open **Pagewave Admin → Processing** or go to `/admin#processing` on your home Companion address. Only the owner on the home network can see this report. It refreshes every 20 seconds while visible. Opening it never starts a job or changes the queue.

- **AI transcription** shows the current audiobook or podcast episode, speech sections remaining and estimated time. Sections are up to five minutes of audio. A track can end in a shorter section.
- **CavaAlign** shows audiobook and EPUB pairs, chapter progress, and counts of aligned and estimated chapters. Estimated chapters use approximate positioning. Excluded chapters do not count towards remaining work.
- Switch queues and choose **Remaining**, **Retries**, **Completed** or **All titles**. The time on a title includes the work ahead of it. Each summary shows its own queue estimate. Do not add the estimates together because the queues take turns.
- **Measuring** means more samples are needed. **No recent update** means the worker has stopped reporting. Uncertain completion times are hidden until updates resume or retries clear.

This is a server update. Existing CPU workers need the matching `audio/jobs.py` and `audio/transcribe.py` from the Companion archive. Back up the worker, wait for an idle cycle and update both modules together in the existing worker environment. Keep the database, cache, models and configuration in place. The Companion installer does not start or provision a speech worker.

## Listen Parties

On the home network open **Pagewave Admin → Listen Parties**. The Overview banner links here when a room is open. Live rooms show the host, current participants, title, local start time and playback state. The page refreshes every five seconds while open. Waiting rooms that never started leave no history.

The last 30 days list each played room once, with the participants who joined and the start and end times. If Companion restarts, the last checkpoint serves as the end time. No invite codes or reactions are recorded. Tracking begins with the server update. Existing personal cards are left alone.

Party playback uses a normal stream slot but cannot replace a personal last-book card. Listeners choose whether to save their position when leaving.
