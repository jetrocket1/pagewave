# Pagewave Admin · v24.13.0

Pagewave moves server tasks into a single responsive dashboard. After installing Companion, open **Settings → Pagewave Admin** from the home connection or bookmark `http://LAN-IP:46328/admin` on a trusted device. Replace LAN-IP with the address of the Linux guest running Companion. Use the paired Audiobookshelf owner account. On Fire TV, enter the displayed address on your phone.

Listening, reading, personal preferences, statistics, Friends, Listen Party and listener requests stay in the apps. The public Friends address always opens the listening experience, even for a linked owner at home. CavaAlign continues to provide timing to readers when available. Opening the dashboard does not start the worker.

## Daily checks

1. **Listener banner** on Overview opens in **Auto**. Live streams take priority. When nobody is streaming, the banner shows the last book, cover, time and available progress for each friend with listening history. The rows stack vertically. An initial appears when artwork is unavailable. Choose **Recent** to see who listened earlier while others are playing, or **Active** to stay on live streams. Recent excludes people streaming now. The number beside Active counts each friend once, even on multiple devices. Your selection stays in place through dashboard updates. Choose **Auto** to resume automatic switching. For access controls, open **Listeners → Listener devices**. There you can review signed-in devices and sign-in history, end sessions or lock remote access. This owner dashboard is separate from voluntary sharing between listeners.
2. **Needs attention** collects pending friend requests, Smart Inbox reviews, ready imports, download cleanup and reported issues. Open a row for details. Existing approval and verification rules still apply.
3. **Server health** summarises the configured services. Use **Refresh** after correcting an issue. With Overview visible, the listener summary refreshes about every 20 seconds and the slower checks about every two minutes. Polling pauses in hidden tabs and open tools.

On a wide desktop, the listener banner spans the page above two columns for the review queue and service health. Use the sidebar to open tools. On a phone or in a narrow window, sections stack in one column. Use the menu button on phones.

| Section | Common tasks |
| --- | --- |
| Listeners | Invite, suspend, set permissions, check sign-ins under Listener devices, link or revoke owner devices |
| Listen Parties | See live rooms and recent sessions |
| Requests | Review and respond to book requests |
| Downloads | Find a book or EPUB, browse series gaps, check transfers and cleanup, see searches and imports in Approval history |
| Smart Inbox | Open Review Smart Inbox for audio and EPUBs, or Comic imports for comics and manga |
| Library | Inspect possible duplicates by title and author, correct titles, manage series, genre tags, podcasts and comics |
| Processing | Follow transcription, CavaAlign and import jobs |
| Media health | Check Jellyfin playback, video sources, VPNs, queues and VM resources |
| Services | Open Diagnostics for service and library warnings, check search health and manage sources |
| System | Open Server Manager for backups, restore checks and hardware, check the installed version and open release notes |

The menu groups sections under **People**, **Content** and **Server**. Escape closes the phone menu. **Refresh** checks the current section immediately. Switching sections reuses recent results in memory. Signing out clears them. An access denial during a dashboard refresh clears the dashboard and prompts you to sign in with the local owner account.

**Needs attention** combines Smart Inbox items into one row. If a queue is too large to display in full, open the row to check the remaining items. **Download cleanup** remains available under Downloads.

In **Library → Book details**, search by title, author or series across the full shelf. The first 40 matches appear immediately. Choose **Show more books** for the next 40. **Possible duplicates** matches the same title and author after ignoring case and extra spaces.

In **System → Server Manager**, check the verification result for the current backup before relying on it. A failed repeat verification clears the previous successful result. Keep the backup key private and preserve a separate copy of the media.

## Media health

Open **Media health** from the sidebar or mobile menu. On narrow screens there is also a shortcut under Server health on Overview. The owner link ends in `/admin#media`. The dashboard is read-only. It never starts a download, retries a search or resets a cooldown.

* **Video searches** counts answered queries, including zero matches. **With results** counts responses containing at least one hit. Response times average successful queries. The window covers 24 hours and the latest 500 local history events. The screen flags a shorter sample. Enabled with no history means the indexer has no measured queries in the sample.
* **Video queues** include items awaiting import. A plus sign marks a partial count when the queue exceeds 100 items. Jellyfin counts playing sessions and excludes paused sessions. Quick Sync is sampled video engine activity across the VM, so direct playback can show zero.
* **Pagewave** shows the current listener count, book search connection and review queues. Open Search health or Transfers for details. Use Refresh to read the latest video snapshot and reload book checks. Video snapshots refresh approximately every 30 seconds and infrastructure checks every five minutes.

Video data requires a local collector. If it stops, the dashboard hides expired readings after 100 seconds. Book checks remain available. Keep the collector and its credentials off the public web server.

Duplicate suggestions do not merge or delete files. Editing a title requires a root owner, a matching current title and unlocked metadata. Check edition differences before editing. Host updates, disk management and VM controls stay in Proxmox. Pagewave does not need a Proxmox token.

### DarkPeers seeding

The private dashboard can show DarkPeers transfer names, local upload ratios and estimated time left to seed. It also displays the latest account ratio, tracker seed count and hit-and-runs when an account monitor is configured. A dash means unavailable. Account data has its own timestamp. Local readings refresh about every 30 seconds.

* Keep your account ratio at 0.80 or higher. Each transfer needs a 1:1 ratio or 144 hours of seeding, including freeleech. Check the current tracker rules before acting.
* The rule applies from 10% downloaded. The time counter starts only when every file is complete. Check stopped and partial downloads first. A disconnected transfer may trigger a reminder after 24 hours and a warning after three days.
* **Verify on DarkPeers** means a local threshold was reached. Compare with your tracker history before stopping or removing anything. The account endpoint supplies totals only. Admin cannot confirm individual credit and has no removal action.
* This view is limited to the home owner. Viewer names and Jellyfin titles stay private. See the collector guide in the Companion archive to enable transfer names.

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

On the home network open **Pagewave Admin → Listen Parties**. The Overview banner links here when a room is open. Live rooms show the host, current participants, title, local start time and playback state. The page refreshes every 20 seconds. Waiting rooms that never started leave no history.

The last 30 days list each played room once, with the participants who joined and the start and end times. If Companion restarts, the last checkpoint serves as the end time. No invite codes or reactions are recorded. Tracking begins with the server update. Existing personal cards are left alone.

Party playback uses a normal stream slot but cannot replace a personal last-book card. Listeners choose whether to save their position when leaving.
