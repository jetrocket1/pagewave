# Pagewave 26.14 · Listening and server guide

This build brings the 26.10–26.14 changes together. Update Companion first, then update the Windows and Android/Fire TV players. After an update, reconnect and reload Companion while online before relying on Downloads. Anyone using an older player can keep listening with its existing controls.

| I want to… | Companion | Windows | Android and Fire TV |
| --- | --- | --- | --- |
| See what is next | Home → Listening plan | Listening plan beside the local queue | My lists → Listening plan |
| Manage saved titles | Library → TBR → Plan my TBR | Listening plan → My TBR | Listening plan → My TBR |
| Add a book or chapter | Player → Book options (•••) | Player → Listening plan and playback options | Book tools → Listening plan and playback report |
| Explain a playback problem | Book options → Report playback issue | Listening plan and playback options → Report playback issue | Listening plan and playback report → Report playback issue |
| Get ready for a journey | Book options → Prepare for travel | Prepare next for offline or download a full copy | Prepare for travel on Android phones. On TV use offline preparation where offered |

The new shared controls use a connected Pagewave account. The Windows queue for files on the PC stays separate. Available actions depend on the connected server, title and account permissions.

## 26.10 · What happened to playback?

If a book stalls, leave the player at the problem spot. Let it try to reconnect. Depending on the player, available files and connection, it can retry a stream, change delivery method or use a valid saved copy. A deliberate pause cancels recovery. If you need the owner to investigate, choose **Report playback issue** and confirm. Check for the sent confirmation. A failed report needs a connection before you can send it.

**What goes to Admin**

- Automatic reliability totals count starts, buffering events, recoveries and failures by day, platform class, connection category and delivery method. The stored counters have no title, position, name, device identifier, IP address, URL or event trail. The server still authenticates requests. The totals are events, so one listen can contribute more than once.
- A confirmed report adds the title, a recording reference, playback position and recent event names with relative times. At most 30 recent events from the last 30 minutes are included. The owner sees up to 50 recent reports, with a server limit of 300. Reports and related playback alerts expire after 14 days. Daily totals use 35 days of storage. An event marked locked in a browser can also mean that Companion went into the background.
- The existing live session view and optional listening history have separate purposes and permissions. Reporting never opts anyone into social sharing. Opening a book still uses your autoplay setting. A new listen or replay starts tracking after 30 seconds of actual listening. Seeking, loading and pauses do not count. Short resumes still save your place.

### Check a recording as the owner

1. From home, open **Admin → Health → Playback**. Compare the last seven days by device and connection. Open **Listener reports → Playback events** for a report. Two reports for the same recording within seven days raise an owner notice.
2. Choose **Recheck** beside a report or an earlier finding to include the reported position, or **Check library** for a full pass. Sign in to Companion at home so the checker can reach the recordings. It waits for playback, server jobs and resource pressure to settle. Check the home session and FFmpeg if it keeps deferring.
3. For ongoing checks open **Schedule and recovery checks**, enable **Overnight library checks**, pick a UTC start hour and save. The default start hour is 02:00 UTC. Scheduling starts off. An enabled scan works within a four-hour window, revisits due books weekly and prioritises repeat reports and previous failures. The server can resume checks on subsequent nights. **Pause checks** cancels the current scan and skips the rest of that window.
4. Review original and mobile sample counts and the problem time. The checker samples ranges, decodes original audio, validates chapter boundaries, tries long seeks and uses the 48k path when the source is eligible. Multiple silent samples merit a listen. Long pauses can be intentional. A pass covers the sampled positions only.
5. For a repeated failure, compare another recording in Find a book. Keep the existing copy until you have verified the replacement. Recheck after a repair. A recovered result means the latest sample passed. These checks never replace media, change progress or start a listening session.

## 26.11 · Prepare for travel

Use a personal, remembered device with permission to download the book. Choose **Prepare for travel**, enter the length of the journey and choose a storage cap. At 1.5×, two hours of listening needs about three hours of source audio, roughly 62 MiB at 48k. Allow room for track boundaries. A short book, the reserve limit or the device download budget can reduce the available time.

- Companion offers 5–720 minutes. Android phones offer presets from 30 minutes to 12 hours. Reserve limits range from 32 to 512 MB. Check the result in **Downloads** before leaving.
- **Prepare now** makes a single reserve. Automatic rolling is optional. When enabled it reuses overlapping minutes and replaces played audio as listening progresses on unmetered Wi-Fi or Ethernet. A browser that cannot identify the network asks before a manual transfer. That confirmation covers only that run.
- There is one reserve per account on this device. Preparing a different book replaces that reserve. Full downloads stay separate. Sync a pending offline position or resolve its conflict before switching. If the recording changes, refresh the library and prepare the new edition.
- Only the saved range is available without a connection. The player pauses at its end and preserves your place. For an entire trip without a signal, use a full download when possible. Verify the expiry shown on the device and test a cold start in airplane mode. A browser can suspend work or remove local storage under pressure.
- A reserve requires an eligible mobile stream and an active offline grant. Use the full-download option when the reserve is unavailable. Permission changes take effect on revalidation. A disconnected device can retain existing access until the grant expires.

## 26.12 · Choose your next listen

**My TBR.** Save a book from the library, a player or Find a book. An exact title and author with a single authorised match can move a waiting title into **Available now**. Check for a new-arrival count in the app after a refresh. Open **My TBR**, filter by availability and mark arrivals seen when ready. If editions are ambiguous, check Find a book. For a missing book choose **Find or request**, review the title, author and format, then submit it yourself. Requests remain subject to permissions.

**Order and discovery.** Use **All titles** to change priority. Drag the grip or use the move buttons. TV and Android use move actions. Follow an author from the library and choose **Check upcoming releases** to look for announced books in known shared series. Results depend on the available catalogue and can be partial. These alerts appear inside Pagewave. No push subscription is required.

**Discover.** Open **Discover more** on Companion Home or **Listening plan → Discover**. A short reason explains each suggestion. Look for the next volume, a familiar narrator, a shorter book or an author outside your recent listens. Popular choices use shared activity when permitted. **Hide** removes a suggestion across your account. **Restore hidden suggestions** brings back hidden picks. Neither action removes books from the library.

**Queue.** Add audiobooks, chapters and podcast episodes. Open the queue and play an entry to begin following that order. A completed queued chapter stops at its boundary. **Ask before playing next** starts on. Turn it off for automatic continuation when the active player allows it. Pauses and failed starts keep the entry. On an unavailable recording, remove the old entry and add the current edition. A stale edit from another device requires a refresh before trying again.

**Prepare next for offline** saves the next item where supported. An optional Wi-Fi setting prepares upcoming audio automatically. A queued chapter can require a full book download. Queue order follows your account. Downloaded bytes stay on the device that prepared them.

## 26.13 · Control automatic decisions

In **Admin → Requests → Approval rules**, start with **Test my rules**. The simulation uses up to 50 recent requests, current permissions, recorded edition evidence and current free space. It never starts a search, changes a request or queues a transfer. **Check** means the evidence needed for a final decision is missing. Edit the draft, test again and choose **Save rules** when ready. The new switches start off and both numeric limits default to zero. Existing request settings stay in effect.

| Setting | Effect |
| --- | --- |
| Trust audiobook requests | Extends eligibility to permitted listeners marked **Auto-approve eligible audiobooks** in their account settings. Check that list first. EPUB permission stays separate |
| Next book in a series | Requires matching catalogue evidence for the selected edition and a single preceding volume by the same author. A listener-entered series name is insufficient |
| Prefer unabridged M4B | Ranks matching recordings using available format and unabridged evidence. It cannot establish whether every file is complete |
| Maximum size in MiB | When enabled, holds automatic audiobook transfers with a missing or excessive size for review |
| Keep free in GiB | Checks free space on the Companion service account’s home filesystem. Automatic transfers must leave the selected reserve. Check other mounted media or download drives separately |
| Try one alternative | After a confirmed, terminal failure of an automatic audiobook transfer with no active transfer left, allow one different verified copy of the same edition. Different source name and size are required. Cancellations, uncertain states, manual retries and linked imports do not qualify |

Check request history and **Admin → Activity** for the reason behind a decision. If an item is still waiting, first check the requested edition, instructions, listener permissions and free space. Manual approval remains available through the existing request workflow. Only approve sources you are allowed to use and share.

### Health and recovery

**Health → Playback → Owner notifications** lists changes such as a failed service, a recovery, repeated transfer failures or an approaching storage limit. Alerts stay in Admin. The weekly summary is generated at the first observation in a new UTC week after monitoring has started. It includes playback totals, recent checks, transfer and service issues, storage and conversion measurements. A service that stops reporting may have unknown status. Look at the last sample in **Services & storage** before acting.

The forecast uses up to 14 days of free space on the Companion data volume. It needs at least four daily readings and a stable capacity. New drives, large deletions and one-off imports can skew it. A forecast of 30 days or less raises a warning. A conversion taking at least five seconds counts as slow. Compare repeated slow renders against the bitrate and other workloads.

**Weekly test restore** is a separate opt-in in **Schedule and recovery checks**. It requires an enabled Server Manager and an encrypted snapshot. It unpacks the most recent snapshot in a temporary private directory, verifies the data, records the outcome and removes the test directory. It leaves live services alone. It does not back up the audiobook files themselves. Arrange a separate media backup and store a recovery key away from the host.

### Recover onto a clean Linux host

Use the managed layout and the same Pagewave version. Review the [Companion installation guide](../pi/README.md#install) and [Admin migration checks](pagewave-admin.md#migration-day) first. During a planned move, stop changes on the source and take a final snapshot. The commands below illustrate paths to two separate, private mounts. Use new filenames. The key is sensitive.

On the original server, run as the Companion service account. If you already have a verified, separately stored key, keep that copy.

```sh
cd "$(systemctl --user show pagewave-companion -p WorkingDirectory --value)" || exit 1
python3 -B server_manager.py check
python3 -B server_manager.py save-key /mnt/private-key/recovery.key
python3 -B server_manager.py backup
python3 -B server_manager.py export /mnt/transfer/server.pwr
```

On the recovery server, install the distribution’s Python cryptography package. Use the matching `server_manager.py` from the server archive, a key owned by your restoring account with mode 600 and a new absolute destination. Choose one command.

```sh
# Stage the managed configuration and supported databases
python3 -B server_manager.py migrate /mnt/transfer/server.pwr "$HOME/pagewave-staged" --key /mnt/private-key/recovery.key

# Or restore only the profile databases for inspection
python3 -B server_manager.py restore /mnt/transfer/server.pwr "$HOME/profile-test" --key /mnt/private-key/recovery.key --group profiles
```

Inspect the staged tree, host architecture and paths. Stop writers before putting verified files into place. Mount the backed-up media, then check a normal listener, a restricted profile, progress, offline permissions and a long seek locally. Keep automation and public access disabled until checks pass. Confirm the playback schedule after recovery. Server Manager snapshots include the personal and group databases. The short-lived playback report database and its schedule are separate. Keep the original host available, with writers stopped, until you confirm the switch.

## 26.14 · Together and Family

**Shared planning.** Open **Listening plan → Together**. Choose an existing listening group and **Join planning**. Each person opts in separately. Share a book, vote on the group’s picks, propose a half-hour time within the next 31 days or mark when you are available. Times display in the device’s local timezone. This does not create a Listen Party automatically. A recommendation can include a note of up to 240 characters for one opted-in recipient. Within Pagewave only that recipient sees the note. Notes expire after 30 days and can be dismissed earlier.

Your private TBR, favourites and goals stay private. Leaving planning clears your contributions, votes, times and recommendations while retaining listening group membership. If you cannot see a title, check the library permissions of the people involved.

**Private monthly goal.** Choose **Goal** or **Private challenge** and set a listening target. The total uses actual listening time from optional personal statistics in the current UTC month. Overlapping sessions count once. A goal never turns on history or shares it. Start a new target each month.

**Approved books only.** Existing accounts keep their access. For a new restricted account, use **Admin → Listeners → Manage listeners → Invite a listener**.

1. Select **Family** and keep **Only books I explicitly approve** selected. A new profile starts empty. To convert an existing listener, edit that person, check the same setting and review the new permissions before saving.
2. In **Access limits** search by author or title, select a specific book and choose **Include**. Repeat for each approved book, up to 100. Remove any unwanted titles. Check whether to allow attached EPUBs.
3. Choose **Preview access**. Check each title, expiry, device limits, reading and download rights. Confirm the invitation or **Save access**. Adding a new volume, author, series or genre to the library never grants access automatically.
4. For an approved-only profile, catalogue requests, author release lookups, shared activity, group plans, podcasts and comics stay unavailable. Other group members cannot share around those limits. Global audiobook download permission applies only to playable titles. Previously exported files cannot be recalled. Review direct Audiobookshelf access separately.

## First checks after an upgrade

- Confirm the server reports 26.14.0, the owner reaches **Health → Playback** and an ordinary listener cannot open Admin.
- Check a saved place on another device. Try a new book for less than 30 seconds, then a longer session. Confirm that only the longer listen starts tracking.
- Save a missing title, queue a chapter, decline the next item and verify the queue on a second client.
- On a test profile, approve one book and verify that a second title remains absent. Check a report on a test recording before relying on the new dashboard.
- Review free space and the latest backup before opting into nightly scans, restore checks or additional request automation.
