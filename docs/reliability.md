# System health and recovery

Open **Find a book → System health** on Windows, Companion, Android or Fire TV. Use the paired owner account. These tools need the v10 Wizarrd integration on the Pi. Mobile and TV also need Companion v10. The usual playback and download controls still work with the previous server.

In **Find a book → Search health**, read the summary first. A source can be paused even when you have download slots left. The source countdown tells you when Pagewave can check it again. The next slot timer tells you when a download can drop out of the rolling allowance. Refresh checks the services without starting a search. Open a recent search for its source responses.

**System health** opens on **Checks** from Find a book. If an approval loses confirmation, look in **Activity** here before submitting another request. Check the destination in the import preview. The combined v10.6.1 update replaces colons in new folder names with a spaced hyphen so Windows-compatible drives accept them. Book metadata keeps the original title. This change leaves existing library folders in place.

| View | What to look for |
| --- | --- |
| Activity | Open an approval to see its reference, recording and time-stamped events. This history starts with v10. Use the regular Missing books → Activity screen for live transfers and import review. |
| Searches | Reopen a recording or catalogue lookup from another device. Expired choices require a new search. A search never grants permission to download. |
| Checks | See the signed Wizarrd connection, library access, qBittorrent, Prowlarr, reported VPN status, storage, backup and possible library discrepancies. Open Search health for allowance and source response times. |
| Cleanup | See verified duplicates and reasons for keeping other folders. Change the review delay for all devices. Requires the v10.2 integration. |

## Filter search results

In **Find a book**, open **Filters**. Enter a narrator or part of their name and an exact catalogue runtime in hours and minutes, such as `22:15`. Select **Apply filters**. These two fields narrow catalogue editions for this session. Leave them blank to include editions with missing details.

Select **Find recordings** to compare listings. Recording filters also work in **Missing books** and **Search series**. Each device remembers them for your account.

- **Prefer M4B** puts M4B listings first and keeps other formats visible. Choose a single format to hide other listings, or **Format unknown** to check listings with no recognised format in their title.
- **Strong matches only** uses Wizarrd’s match checks. **Labelled unabridged only** requires the word “unabridged” in the listing title. Some complete editions omit that label.
- **Reset filters** restores the results already returned. Changing filters does not contact more sources. In a series, hiding a selected recording clears its selection before review.

Catalogue runtime and listing labels cannot verify the files. Check the measured duration and track warnings before import.

## Recording checks

In **Find a book**, select **Find recordings**. The score out of 100 comes from Wizarrd’s listing comparison. It does not measure the probability that the audio is complete. **Strong match** appears first and requires a confident Wizarrd verdict, a score of at least 70, title and author evidence and no explicit report of zero seeders. Pagewave shows the format, narrator evidence, series and seeder count when available. Check the edition before approving. A different recording can have the same title and author.

In **Missing books → Activity**, open **Review import**. The Pi checks the duration and samples both ends of every audio track. The estimate appears after two tracks and adjusts as the checks run. **Run in background** lets you keep listening. Windows can show desktop alerts while Pagewave runs if import alerts are enabled. Companion, Android and Fire TV show in-app notices while active. Reopen Activity to review the result, acknowledge any warnings and approve the import separately.

- Pagewave looks for missing and duplicate numbers in numbered tracks and flags possible archive parts. It recognises PAR2 repair files separately. It never extracts an archive during review.
- A clean check cannot rule out an abridgement, missing content inside a track or a different edition. Pay attention to differences in runtime and narration.
- Completed checks stay in memory on the Pi for up to an hour, limited to 64 reviews. Closing the app leaves the check running. Restarting Wizarrd clears it. Reopening and approving recheck the transfer, file attributes, edition and destination. Changed files require another check.
- A check never approves an import. If the app loses the connection, return to Activity to check the current state.

## Search pacing

Pagewave sends one recording search at a time to each configured source, with at least ten seconds between request starts. Wizarrd’s existing limits also apply. Identical queries can share successful candidates for three minutes in memory. Pagewave checks each candidate against the selected edition and previous rejections again. Source failures and empty results do not enter this cache.

**Search incomplete** means a source failed or paused. There may still be a recording. **Retry failed sources** keeps results from sources that responded. After a timeout, the Pi gives that source at least 90 seconds to finish any outstanding work. A longer Prowlarr pause still applies. A source can be unavailable even when the download counter shows spare slots.

## Source cooldowns and saved recordings

Open **Find a book** on Windows, iPhone Companion, Android or Fire TV. A source can be paused even when you have download slots left.

- **Next slot** shows when a previous download leaves the rolling allowance.
- **Source paused** counts down to the next check against Prowlarr’s reported pause end. Pagewave shows a reason when it can match the failure to a known error category. A pause can be extended. Wait for a fresh status before trying again.
- **Save for later** keeps your recording selection on the Pi. You can also save a series selection from the approval screen. If a request is refused before transfer, check **Saved recordings** for the selected edition. An unconfirmed request needs an Activity check instead.
- **Saved recordings** appears in Find a book when choices exist. Open a recording, review its details again and approve manually. A saved selection never starts a transfer on its own. **Forget** removes the choice. Selections are shared through the paired Wizarrd owner, stay in memory for up to 24 hours and expire on restart. A recording can become unavailable in the meantime.
- Pagewave checks the source during approval and checks for recovery in the background on the Pi. While Pagewave is running, Windows can show desktop alerts. Companion and the Android and Fire TV apps check while open. Alerts are deduplicated per device. Check Activity for any existing request before resubmitting.

For the source status and saved recordings, upgrade both the Wizarrd integration and Companion. Keep the Pi and trusted clients on the same private network.

## Leave a series running

On Windows or iPhone, select **Search series → Finish searches on Pi** while the search is running. On Android or Fire TV choose **Search on Pi → Queue searches**. In **System health → Searches** open the results and review the edition, narrator and file size. Approve only recordings you have permission to download and share. Use **Activity → Review import** for the separate import decision.

The shared queue keeps up to 40 distinct recent volume searches at a time. If some are missing, review current results and start a fresh search for the rest. The Pi runs up to two background recording lookups at once. Read requests can recover after restart. Interrupted in-flight searches are retried at most twice within an hour. Completed search choices normally expire after ten minutes. The server keeps searchable metadata for up to 24 hours. Clearing device history does not erase this server history. Approval choices and indexer download URLs are excluded from the tracking database.

## If something stops

- **No confirmation**. Check System health → Activity. The server compares the release identifier and transfer record and never automatically resends an approval. A matching title alone is insufficient. If an uncertain claim remains after checking Wizarrd and the client, keep its reference for administrator review. There is no automatic override.
- **Cooldown or VPN unavailable**. Wait for the source or VPN to recover. Refresh Search health before trying again. A configured indexer can still be offline. The dashboard reports observations and the last known VPN reading, and does not change routing.
- For a **stalled** transfer, check peers, storage and the connection. After cancellation, Pagewave checks whether any partial files can safely be removed. Open **Admin → Activity → Download cleanup** for the outcome. Older cancellations still need manual review.
- **Review**. The server checks the import plan, samples audio near the beginning and end of each track, reports chapter and artwork metadata, and flags possible duration, numbering or tag mismatches. Sampling cannot guarantee every frame plays. A failed probe or changed destination blocks import.
- **Awaiting indexing**. Wizarrd requests an Audiobookshelf scan on import. Allow time for its normal scan retry and library sync. The ledger refreshes about once a minute. Indexed means Wizarrd linked an owned Audiobookshelf item. Refresh Pagewave to see it. Ownership discrepancies and possible missing parts require review.

## Review duplicate downloads

On Windows, iPhone Companion, Android or Fire TV, open **Find a book → System health → Cleanup**. The owner can change **Review after import** for the whole Pi. Choose immediate review, 24 hours (default), 3, 7, 14 or 30 days. The wait starts at the later of the recorded import or the last change in the download folder.

The Pi checks about every 15 minutes, even with the PC off. It offers only complete, stopped Pagewave transfers for single recordings with a matching Audiobookshelf item. Active or seeding transfers, bundles, replacement jobs, cancelled downloads, ambiguous ownership, links and missing or different files are kept. Checking large files can take a few minutes. You can close the screen.

### Alerts and group approval

When the Pi finds new eligible downloads, Windows shows a banner in Pagewave and can send a desktop alert while minimised. Turn **Import and cleanup alerts** on or off under **Missing books → Activity**. Companion shows a **Review** alert while open. On Android and Fire TV, link Companion once and look for an in-app message directing you to **Missing books → Cleanup**. Closed apps check when you return. Notifications never remove files.

With two or more eligible downloads, **Review all** shows the number and combined size. Read the list of titles and choose **Keep all files** to go back or **Remove all** to approve that exact list. Downloads that become eligible later require another review. The Pi rechecks each copy, skips anything that no longer qualifies and stops on an uncertain removal. Return to Cleanup for the result. If the review expires, refresh and review the current list.

Choose **Review** for one title, check the size, then choose **Keep files** or **Remove duplicate**. The latter permanently removes the stopped qBittorrent entry and its staged files. Pagewave repeats the file checks, including SHA-256 for every file, before removal. The imported files and listening history stay in place. Refresh if a review expires or a response is interrupted. If the entry was removed but a file changed, inspect the remaining folder manually.

## Download readiness

In **Find a book** or **Missing books**, select a recording and choose **Review**. For a series, review your selection together. Open the status above the approval button to see more detail or choose **Recheck**. You can also select the indicator with a Fire TV remote.

| Indicator | What to do |
| --- | --- |
| Grey · Checking | Wait for the Pi. Approval is disabled during the check. |
| Green · Ready | Review the edition and approve when ready. The source has responded recently. |
| Amber · Caution | Review the warning before deciding. The source may need a live check, the VPN reading may be unknown, or few slots may remain. Older Pi integrations provide limited checks. |
| Red · Unavailable | Wait for a pause or a slot countdown, look in Activity for an existing request, or check the VPN, download client or free space. Approval stays disabled. |

The **match score** describes the listing’s fit to the requested book. Check the narrator, format and edition separately. Green cannot guarantee the recording is complete or has active seeders.

The Pi checks the download client, VPN reading, Prowlarr state, available slots, staging space and duplicate requests. A series needs space for the sum of the advertised sizes and enough slots on each source. Extraction and importing can require extra space. Approval checks run again on the Pi, one recording at a time. Other activity can change the result.

During review, the apps refresh about every 20 seconds and at countdown boundaries. The Pi shares brief cached checks across devices. **Recheck** reads local status without submitting a new book search. A recovery notice in the open review or a verified source alert never sends a download automatically. Returning to green still requires approval.

## Connection history

Open **Find a book → Search health → Connection history** on Windows, Android, Fire TV or iPhone Companion. The Pi keeps up to 80 recording outcomes from the last day in memory. The newest ten appear with UTC times. Restarting Wizarrd clears these events. The monitor separately keeps the last ten status changes on the Pi and shows up to six from the last day. Neither history includes queries, tracker links or credentials.

- **Awaiting a live search** means a search can be tried. A cooldown ending, an online VPN or a cached result cannot confirm recovery. A fresh recording response or a matching successful query in Prowlarr history confirms it. Approval stays manual.
- **Retry delay** increases with successive errors, up to ten minutes. Pagewave also respects longer Prowlarr pauses. Refresh checks local status without submitting a new recording request.
- **Missing files** in a stopped transfer can prevent VPN switching even when nothing is moving. Check the original download and the imported audio separately. Never discard an incomplete transfer just to clear this warning.
- With the combined Pi update, extracted archives stay in staging. They use additional disk space until reviewed. A restricted library account skips privileged scan and metadata operations. Keep Audiobookshelf folder watching enabled or scan from an authorised account after an import.

## VPN monitoring and failover

On a paired owner account, open **Find a book → Search health** and select **Refresh**. Windows, iPhone Companion, Android and Fire TV show the current Proton server, the age of the check and the most recent switch or rollback. **System health → Checks** includes the same report. If the reading is more than 210 seconds old, check the timer on the Pi.

### Enable the optional monitor

This is for an existing Pagewave Pi with a private, single-peer Proton WireGuard profile at `~/.local/share/pagewave-downloads/proton/wireguard/wg0.conf`. It expects the pinned Gluetun container `pagewave-vpn`, an enabled firewall, the standard Pagewave VPN network for Jackett, Prowlarr and qBittorrent, and a separate `pagewave-wizarrd`. The host user needs Docker access, Python 3.10 or newer and a systemd user session that runs after logout. Keep the existing health reporter in place. The monitor runs locally on the Pi and requires no PC or permanent SSH key.

After the [combined upgrade](#upgrade-an-existing-pi), run these commands from the extracted Wizarrd directory as the normal Pi user. Adding `--site` enables checks against the configured AudioBook Bay homepage through Jackett’s VPN route. Omit it from both commands to monitor the tunnel alone.

```sh
python3 -B vpn_watch.py --check --site &&
python3 -B vpn_watch.py --install --site
systemctl --user status pagewave-vpn-watch.timer
```

- The timer checks the VPN about once a minute. Site checks run every ten minutes while healthy and more frequently to confirm a fault. They send no book details or credentials. The monitor makes no searches, downloads or imports.
- Three consecutive unhealthy VPN readings or three site connection failures with a working HTTPS control are required. HTTP errors, certificate problems, rate limits and Prowlarr pauses never count as site failures. The monitor leaves manually stopped containers alone.
- Active transfers, seeding, pending imports and uncertain activity block a switch. At most one attempt per hour and two per rolling day are allowed. The monitor uses a different UK or Netherlands Proton P2P server from Gluetun’s installed catalogue. It preserves the private key and changes only the peer endpoint and public key.
- The monitor stops the three dependent services during a switch. It verifies Gluetun health, firewall policies, the tunnel route and HTTPS before starting the download client. A failed check triggers rollback. If the original tunnel also fails verification, clients stay stopped. Review the Pi before restarting them.
- To stop future checks, run `systemctl --user disable --now pagewave-vpn-watch.timer`. Let any switch in progress finish. Check the last run with `systemctl --user status pagewave-vpn-watch.service`. The last pre-switch profile in `~/.local/share/pagewave-vpn-watch/previous.conf` contains a private key. Keep it private.

## Upgrade an existing Pi

For [Friends request fulfilment](friends.md#fulfilling-a-request) or the [source manager and intelligent search](wizarrd.md#check-another-source), use the **combined Wizarrd package**. It updates both the search adapter and Pi Companion. If you only use Audiobookshelf without Wizarrd, use the [Companion-only update](../pi/README.md#install).

For v15.2.2, use the combined upgrade even if you already installed the v15.2.1 search patch. If a manually approved magnet is stuck before it has retrieved any metadata, pause it in Activity. Append `--stopped-magnets` only for stopped, empty Pagewave jobs. Other active work must finish first. After installation, see [Download queue](wizarrd.md#download-queue).

The v15.2.2 installer supports the single-owner Pagewave 10.7.0, 12.3.0, 12.4.0, 12.6.0, 12.9.0, 13.0.0, 13.0.1, 13.3.x, 14.6.0, 14.8.0, 14.9.x, 15.0.0, 15.2.0 and 15.2.1 Wizarrd overlays on pinned AudioBook Wizarrd 0.15.31, Docker Compose, the existing read-only Python module mounts and a paired Companion 12.2.0 through 15.2.0 service. Wait for transfers and imports to finish and pause playback. Use the combined installer once. It includes Companion and restarts only Wizarrd and Companion. Temporary sessions and searches can end.

To use [direct Jackett](wizarrd.md#direct-jackett) on an existing managed installation, append `--jackett` to the upgrade command. Without the flag, existing routes stay in place. The installer checks local capabilities and copies the API key privately on the Pi. Never post the key or configuration. Keep Prowlarr running for shared limits, pending holds and any additional sources. The managed VPN watcher is updated during installation. Before a rollback restore its previous script alongside the previous Compose configuration.

For a combined upgrade with Smart Inbox, wait until the worker is idle and back up its private queue. After the combined upgrade, [reinstall the worker](wizarrd.md#enable-the-optional-worker) from the same archive with the existing paths. This includes the catalogue description fix and enables optional cleanup.

1. Download the [v15.2.2 Wizarrd archive and checksum](https://github.com/jetrocket1/pagewave/releases/tag/v15.2.2) to a new private directory on the Pi. It includes Companion v15.2.2 under `companion/`. The smaller standalone Pi archive only updates Companion.
2. For optional [series discovery](wizarrd.md#discovered-series), append `--discover` to the last command. This enables catalogue lookups and lets signed-in owner apps fill missing series metadata for exact matches. Omit the flag to keep discovery disabled on a fresh upgrade. As the normal Pi user, verify and extract the archive. Replace `PI_ADDRESS` with your Pi’s private IPv4 address.

```sh
sha256sum -c Pagewave-15.2.2-Wizarrd.tar.gz.sha256 &&
tar -xzf Pagewave-15.2.2-Wizarrd.tar.gz &&
python3 -B upgrade.py --companion companion --ip PI_ADDRESS
```

3. Wait for **Ready**. Reopen Companion and check System health on each device. If the installer stops before the restart, check its version, permissions and mount requirements. Avoid a blind retry after a connection drops. Check the server version first.

## Server Manager

On the home network, sign in as the owner. In Companion, open **Settings → Server Manager**. Windows, Android and Fire TV offer the same controls in the owner's home services. Friends and remote devices cannot open the manager. Only a shell on the server can export a backup, copy its key or restore data.

### Enable daily recovery

This is optional for the managed Linux layout using Companion on 46328, Audiobookshelf on 13378 and the Wizarrd bridge. Install Python 3 with the distribution's cryptography package (on Raspberry Pi OS, `sudo apt install python3-cryptography`). Run as the same account as Companion. Stop if the preflight reports missing data or a different layout. Review the file list in `server_manager.py` for custom installations.

```sh
cd "$(systemctl --user show pagewave-companion -p WorkingDirectory --value)"
python3 -B server_manager.py check
python3 -B server_manager.py enable
```

**Backups** shows the last restore test and total space used. Companion checks every 30 minutes and creates a snapshot when the latest is at least 24 hours old. **Back up now** has a ten-minute cooldown. Each backup is encrypted and restored into a temporary directory for validation, including a SQLite integrity check for each database. The three newest snapshots are kept, including manual backups. A failed test leaves the previous snapshots in place. Keep 2 GiB free plus workspace for the copies. Limits are 32 MiB per file and 160 MiB total input.

The snapshot covers the managed Companion profiles, listening history, ratings, bookmarks, Friends settings, Audiobookshelf database, Wizarrd activity, Smart Inbox queue, selected downloader configuration and resume records, and service definitions. The databases may contain account data and the configuration may contain credentials. Treat recovered files as private. Audiobooks, EPUB files, artwork directories, podcast audio, transfer payloads and Inbox originals stay on their existing disks. Keep those disks. This is not a disk image. Provision the OS, system packages, proxy, DNS, VPN and network shares separately. Device-local data and individual client sessions are outside the recovery plan.

**Hardware** shows memory, system disk, load and temperature where available. When enabled, the manager samples every 45 seconds. At high load, 75 °C or under 512 MiB available RAM, it can temporarily reduce CPU quotas for active managed Inbox and alignment workers. It restores its previous limits after pressure eases. Paused workers stay paused.

### Practise recovery and move servers

1. Open **Migration → Run preflight** and **Test latest backup**. Check the date and results. The test leaves the live installation running.
2. Keep a private offline copy of the key. Snapshots live under `~/.local/share/pagewave-server/` and the key under `~/.config/pagewave-server/`. Losing that drive can lose both. Supply new filenames on two separately secured destinations. Never post a key in a message or issue.
3. On moving day, pause writes, playback, imports and transfers across services. Take a final snapshot. Each database is consistent individually. A quiet server avoids changes between copies. Export the latest verified snapshot. Example paths below assume mounted, private Linux storage.

```sh
python3 -B server_manager.py save-key /mnt/private-key/recovery.key
python3 -B server_manager.py backup
python3 -B server_manager.py export /mnt/transfer/server.pwr
```

4. On the replacement Linux host, use the same version of `server_manager.py`, install Python cryptography and make sure the key is owned by the restoring user with mode 600. Use a new absolute destination. Choose **one** command. The second example recovers the Companion profile databases only.

```sh
python3 -B server_manager.py migrate /mnt/transfer/server.pwr "$HOME/pagewave-staged" --key /mnt/private-key/recovery.key
python3 -B server_manager.py restore /mnt/transfer/server.pwr "$HOME/profile-test" --key /mnt/private-key/recovery.key --group profiles
```

5. Review the architecture, missing tools and mount warnings. The staged tree mirrors paths relative to the old home. Install matching versions for the new CPU, review paths and service permissions, then put the selected recovered files in their corresponding locations with services stopped. Reconnect the media drive at the same paths before scanning. Reinstall Companion and check the owner account, a friend, playback, progress and library counts locally. Re-enable backups on the new host.
6. Switch the local address or proxy only after those checks pass. Resume automations on one host only. For rollback, stop the replacement and switch back to the preserved original before allowing new writes. The wizard never changes the network or starts restored services automatically.

## Backups and rollback

- The update saves the previous Compose configuration, mounted Python sources and previous Companion service definition privately under the printed backup directory. Wizarrd stores a one-time settings and user snapshot under the matching directory in `/data`. These settings can contain secrets. Keep backups private.
- The Pi keeps up to seven local daily SQLite snapshots of the activity database under `/data/pagewave-reliability` and of ratings, notes, DNF and listening history in `~/.local/share/pagewave-companion/statistics-sessions-46328-13378/backups` for the default ports. Previously deleted data can remain until rotation. These copies share the Pi’s disk failure risk.
- The installer excludes media, cover folders, saved browser sessions, the full Wizarrd catalogue and the Audiobookshelf library. Audiobookshelf owns its users and playback positions. This is not an Audiobookshelf server backup.
- If startup checks fail the installer attempts to restore the previous configuration and service. For manual rollback, pause playback, stop new approvals, restore `compose.original` over the original Compose file and recreate only the Wizarrd service. Restore `previous.service` as `~/.config/systemd/user/pagewave-companion.service`, run `systemctl --user daemon-reload`, then `systemctl --user restart pagewave-companion.service`.
- For recovery of an individual SQLite database, stop its service, preserve the live database and any WAL and SHM files together in another private directory, verify the chosen snapshot with `PRAGMA integrity_check`, then restore a copy with the original name, owner and permissions. Restart and compare Activity with Wizarrd before approving anything. Never replace the Wizarrd database with the partial settings snapshot.
