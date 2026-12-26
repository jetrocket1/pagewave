# Optional Wizarrd approval service

## Recording details for automatic requests

When the search results lack narrator or runtime, the signed request queue can check up to two exact title and author matches. Each page uses one search slot. The local ledger remembers attempts across restarts for 30 days. Manual searches and BookVault do not use the helper. A catalogue record alone cannot verify a listing. Check **Admin → Requests** for the reason an edition needs review.

The optional `pagewave-metadata` container runs `pagewave_metadata.py` with Python from the pinned Wizarrd image in the VPN container’s network namespace. Use the same unprivileged UID as Wizarrd, a read-only root filesystem, no capabilities, no published ports, and no media or config mounts. Mount the script read-only and share just Wizarrd’s private `/data/pagewave-search/metadata` directory (0700) at `/run/facts`. The helper listens on `details.sock` and connects to the configured source over HTTPS on `tun0`. It rejects redirects and unrelated paths.

When replacing the VPN container, recreate the helper in the new network namespace. Check the socket from Wizarrd and the tunnel binding before enabling lookups. If the helper or VPN is unavailable, the source is paused, or the evidence conflicts, unverified recordings stay on hold. Recheck the source and edition before retrying. Never clear usage records to force a retry.

For v19.4.1 see [BookVault](https://github.com/jetrocket1/pagewave/blob/v19.4.1/docs/wizarrd.md#bookvault). On a compatible existing Pagewave Pi use the Prowlarr BookVault API definition and a separate qBittorrent BookVault category. The optional ratio timer uses the local Docker services and stores a numeric status on the Pi. Run the preflight before enabling it. Keep credentials out of tickets and logs. BookVault cleanup stays locked without tracker confirmation of 72 credited hours. From v19.4.0 run `python3 -B upgrade.py --check` then `python3 -B upgrade.py` when idle. Companion stays on v19.4.0.

For v15.2.2 use the [Pi upgrade guide](https://github.com/jetrocket1/pagewave/blob/v15.2.2/docs/reliability.md#upgrade-an-existing-pi), then follow the [download queue guide](https://github.com/jetrocket1/pagewave/blob/v15.2.2/docs/wizarrd.md#download-queue) to opt in to tracker recovery on a dedicated Pagewave client. The optional `--jackett` flag requires the private Pagewave Docker network, the existing AudioBook Bay via Jackett Torznab entry and a local Jackett server on port 9117. The installer copies only its API key and route settings to the private `/data/pagewave-search/direct.json` file (mode 0600). Keep it out of support reports. The adjacent SQLite file stores timestamps and outcome codes. A direct route in shared mode requires the configured manager to verify existing pauses and rolling caps. A confirmed Prowlarr transport failure has a separate 90-second wait on an existing direct route. Rate limits, access refusals and unconfirmed pauses retain the full restriction. Never switch routes during a pause.

For a separately provisioned **standalone** Jackett source, the administrator can supply that private JSON file with fields `apiKey`, `sourceId` (the positive ID selected in Wizarrd) and `managed` set to false before starting Wizarrd. This is only for a source with no shared manager usage, caps or holds. Use the same private network and VPN monitor. Pagewave recording searches and approved grabs for that ID use local accounting. Native Wizarrd scheduled searches and other integrations may still require Prowlarr. To retire a route, stop new searches and approvals, wait for active holds and usage windows to expire, then remove the configuration from the running service's path and restart. Retain the usage database. Review an access refusal with the provider before clearing any local hold.

Version 14.9.2 adds an owner shortcut for the optional [Smart Inbox worker](https://github.com/jetrocket1/pagewave/blob/v14.9.2/docs/wizarrd.md#smart-inbox) alongside [source recovery and queued searches](https://github.com/jetrocket1/pagewave/blob/v14.9.2/docs/wizarrd.md#source-recovery) and includes [owner-approved Friends requests](https://github.com/jetrocket1/pagewave/blob/v14.9.2/docs/friends.md#fulfilling-a-request). Install the [combined update](https://github.com/jetrocket1/pagewave/blob/v14.9.2/docs/reliability.md#upgrade-an-existing-pi) to upgrade the integration and Companion together. The EPUB search task and review service below are optional. EPUB search reads local feeds and filtered matches without starting a transfer or import.

The optional [VPN monitor](https://github.com/jetrocket1/pagewave/blob/v10.6.0/docs/reliability.md#vpn-monitoring-and-failover) runs on the Docker host. Once the combined upgrade passes, run `python3 -B vpn_watch.py --check --site` and then `python3 -B vpn_watch.py --install --site` on a supported Pi. Omit `--site` for tunnel checks only. The monitor installs a user timer. Disable it with `systemctl --user disable --now pagewave-vpn-watch.timer`.

For an existing v10.6.1 Pagewave integration, start with [v10 setup, diagnostics and rollback](https://github.com/jetrocket1/pagewave/blob/main/docs/reliability.md). The v10 approval and import modules depend on `pagewave_cleanup.py`, `pagewave_health.py` and `pagewave_ledger.py`. Upgrade them as a set. Use a disposable data directory and `PAGEWAVE_MAINTENANCE=0` for the isolated container tests.

**Series discovery** is optional in v10.7.0. Add `--discover` to the combined upgrade only if the owner agrees to catalogue lookups and automatic exact-match series tags. See [the discovery guide](https://github.com/jetrocket1/pagewave/blob/v10.7.0/docs/wizarrd.md#discovered-series) for data use and controls.

[Listener guide](../../docs/wizarrd.md) · [Printable guide](../../docs/Pagewave-Missing-Books-Guide.pdf) · [Service checks](../../docs/automatic-downloads-plan.md#server-dashboard)

**For server administrators.** Start with [Server setup](#server-setup) for a new deployment. For upgrades, read the sections from your installed version forward. Adding the approval and import modules does not enable pause, resume and cancel on its own. Review the pinned tracker requirements below.

This integration is for **AudioBook Wizarrd 0.15.31** with a dedicated Windows owner account, a trusted private home network, configured torrent indexers and a working download client. It depends on Wizarrd internals. Keep the image pinned. These files do not install an indexer, downloader or VPN, or enable automated downloads. The optional tracker suppresses retries for cancelled books.

The desktop uses the existing series API and a separate pairing secret. Requests to the approval service and its replies use HMAC-SHA256. HTTP still exposes the series API key, catalogue and search results to observers. Keep port 8790 private. Use a dedicated instance for a household with a single shared library. The service checks monitored series with owned items across the server. It does not implement per-user library restrictions.

## EPUB search task

The [Windows EPUBs tab](../../docs/wizarrd.md#epub-discovery) uses the existing signed approval channel. The search task is separate from Wizarrd’s automatic ebook downloader. Leave that downloader disabled for manual review. The task opens Wizarrd’s database read-only and reads attachments from the configured Audiobookshelf libraries. It never approves or imports a file.

**Upgrade from the v7.17.0 integration** on a Linux host with systemd user services and the pinned Wizarrd container. Back up the database, Compose file and existing approval module. Wait for a quiet queue. Verify the v7.25.0 Wizarrd archive against the release checksum, then extract into a private directory.

1. Copy `pagewave_epubs.py` to the host directory mounted at `/data`. The task maintains a private cache under `/data/pagewave-epubs`. Keep this folder out of public shares.
2. Mount the new `pagewave_approvals.py` read-only at `/app/abw/pagewave_approvals.py`, replacing the prior mapping. With v9.1 or later, also mount `pagewave_epub_review.py` at `/app/abw/pagewave_epub_review.py:ro` even for search-only access. Keep the other modules and pairing secret. Validate Compose, then recreate only Wizarrd. This clears temporary search tickets.
3. Edit `pagewave-epubs.service` if your Docker binary or container name differs. Install the service and timer under `~/.config/systemd/user/` on the Docker host. Use a user with Docker access and lingering enabled so the timer runs after logout. Run these commands in that account.

```sh
systemctl --user daemon-reload
systemctl --user enable --now pagewave-epubs.timer
systemctl --user start pagewave-epubs.service
systemctl --user list-timers pagewave-epubs.timer
journalctl --user -u pagewave-epubs.service -n 10
```

The timer checks for changes every ten minutes. The first run fetches public catalogue metadata. Project Gutenberg refreshes weekly and Standard Ebooks new releases daily. Title and author searches go only to enabled Prowlarr indexers selected in Wizarrd that advertise category 7020. Each pass sends up to three new queries. Completed queries are cached until the title, author, language or set of eligible providers changes. There is no new listening port.

To stop further searches, run `systemctl --user disable --now pagewave-epubs.timer`. Restore the previous Compose mapping and recreate Wizarrd to remove report access. Stopping this task leaves your audiobook files and listening progress intact.

### Additional ebook catalogues

Version 7.25.1 adds two optional search sources directly to the Pi task. No new service or port is required. On a v7.25.0 installation, back up the previous script and replace only `/data/pagewave_epubs.py` in the mounted data directory. Upgrade Windows for the new prices and links. The approval module and timer are unchanged.

To opt in, create `/data/pagewave-epubs/catalogues.json` after the first run. Use a private file readable by Wizarrd. Each enabled source receives title and author queries from the Wizarrd container. These requests go directly to the services, outside any separate Prowlarr VPN configuration.

```json
{"archive": true, "apple": true}
```

- **archive** searches Internet Archive metadata for unrestricted EPUB records with public-domain or Creative Commons markers. The user reviews the edition and licence.
- **apple** uses the [Apple Search API](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/Searching.html) for UK ebook store listings and indicative prices. The UK shop includes translations. The task looks for common English words in each listing description and discards the description. This can miss valid editions or include a translation, so check the language before purchase. These are separate from confirmed file formats. The task never buys or downloads a book.

The timer processes up to six new catalogue requests per pass and caches completed searches, including empty results. Multipart titles can share a single search. Failures remain pending. To disable a source set its value to false. To refresh cached listings, move `catalogue-cache.json` out of the cache directory while the task is idle. Run `systemctl --user start pagewave-epubs.service` to check the next batch. The Windows Refresh button reads the most recent report.

## GraphicAudio grouping

The [v7.17.0 add-on](https://github.com/jetrocket1/pagewave/releases/tag/v7.17.0) is optional for an existing Pagewave 7.16 installation with Wizarrd 0.15.31. Only Wizarrd changes. See the [listener examples](../../docs/wizarrd.md#multipart-graphicaudio-books). The add-on writes the series into the new book’s `metadata.json` before the scan. Keep Audiobookshelf’s metadata.json scanner enabled. No API key or new network service is required.

1. Wait for a quiet queue. Back up the Wizarrd database and Compose file. Verify the release archive with its SHA-256 file and extract it in the Compose directory. Alternatively, copy `pagewave_graphicaudio.py`, `prepare_graphicaudio.py`, `pagewave_imports.py` and `test_graphicaudio.py` from this directory to a new `graphic-7170` folder.
2. Run these commands in the Compose directory. The generator accepts only the original pinned importer and refuses to overwrite its output. Stop if the hash differs or you have customised the import review module.

```sh
umask 077
docker exec pagewave-wizarrd cat /app/abw/importer.py > graphic-7170/original.py
python3 -B graphic-7170/test_graphicaudio.py
python3 -B graphic-7170/prepare_graphicaudio.py graphic-7170/original.py graphic-7170/prepared.py
```

3. Grant the container user read access. Under the Wizarrd service’s `volumes`, replace the previous `pagewave_imports.py` mount and add the other two. Keep one mount per target.

```yaml
- ./graphic-7170/pagewave_imports.py:/app/abw/pagewave_imports.py:ro
- ./graphic-7170/pagewave_graphicaudio.py:/app/abw/pagewave_graphicaudio.py:ro
- ./graphic-7170/prepared.py:/app/abw/importer.py:ro
```

4. Run `docker compose config -q && docker compose up -d --no-deps --force-recreate wizarrd`. Reopen any expired reviews. Verify the proposed series and number on the next eligible import. To roll back, restore the previous Compose file and recreate only Wizarrd. Existing metadata stays in place.

## Upgrade from 7.15.0

Back up the database and Compose file. Replace the read-only `pagewave_approvals.py` mount with the v7.15.1 version. Keep the existing catalogue, tracker, control and import modules. When no transfers or approvals are running, validate Compose and recreate Wizarrd. This clears old search tickets. Update the apps and Pi Companion for automatic retries.

Catalogue and recording searches use separate bounded queues. Completed results are retained for up to ten minutes, with the earliest expiring results removed first under load. Running searches and approvals are protected. For installation files, use the named Wizarrd package linked in the [setup and recovery guide](../../docs/reliability.md).

## Upgrade from 7.13 or 7.14

Back up Compose, the database and the existing modules. Replace the read-only `pagewave_singles.py` mount with the v7.15.0 version. Validate Compose and recreate only Wizarrd when there are no active transfers or approvals. Update the apps and Companion. No new pairing or database migration is required.

**Find a book** now includes series volumes returned by the configured marketplaces. Try a series name outside your library and check the numbers on the results. Selecting a recording still requires explicit approval. A request stores the catalogue sequence and available series metadata without creating a monitored edition. The existing marker, import review, duplicate protection and transfer controls apply. Use the isolated test instructions below before deploying.

## Upgrade from 7.11 or 7.12

For v7.13 artwork, back up the Compose file, existing modules and database. Replace only the read-only `pagewave_singles.py` mount with the current version. Validate Compose and recreate Wizarrd when no transfer or approval is in progress. Keep the existing pairing and account settings. Update Pi Companion and your client apps. Older search results remain usable without artwork.

For catalogue searches the adapter requests up to 32 small JPEGs from `m.media-amazon.com` over HTTPS. The image service sees the Pi’s outbound IP address and requested image identifiers. Only fixed-format IDs are accepted and redirects are disabled. The adapter caches thumbnails in memory, places them in the signed catalogue response and omits unavailable images. Ratings, subtitle and genres depend on the marketplace. These display fields do not change edition matching, monitoring or approval.

## Upgrade from 7.10

Back up the database and Compose file. On the pinned 0.15.31 setup replace the approval, control and import modules together. Add the read-only `pagewave_singles.py` mount shown under [Server setup](#server-setup). Keep the existing restricted user, pairing secret, API and tracker mounts. Validate Compose and recreate the service. **Find a book** uses the configured Audible marketplaces to look for standalone editions. Each search stays separate from the watchlist. Only a manual approval creates a standalone transfer.

Standalone requests are associated with their server-side download marker in the settings table. The controls and import service reject unrelated single-book transfers. Keep these records and the cancellation records when upgrading. Do not downgrade while transfers await approval.

For [Pi Companion](../README.md#missing-books), issue a separate API key for the same restricted non-admin integration user. Set up the private owner configuration on the Pi. Leave the Windows key in place. Do not share these credentials with browsers.

Run `test_singles.py` under the same isolation rules as the other tests. Repeat `test_imports.py` with `PAGEWAVE_TEST_SINGLE=1` for standalone checks.

## Upgrade from 7.9

Windows 7.10 controls require a single Wizarrd worker, qBittorrent 5, category `pagewave` and the matched tracker, search and cleanup overlays. Back up Compose and the database. Keep the pairing file, API, database and import mounts. Copy the new `pagewave_approvals.py`, `pagewave_controls.py` and `prepare_controls.py` to a private `approvals` directory alongside Compose.

```sh
mkdir -p approvals/base
for module in search torrent cleanup; do
  docker exec pagewave-wizarrd cat "/app/abw/$module.py" > "approvals/base/$module.py"
done
python3 approvals/prepare_controls.py
```

The generator checks exact file hashes for the 0.15.31 Pagewave future-only deployment. Its search overlay contains **site-specific policy**, so other installations need a code review and adaptation. If the generator stops, keep the existing service in place. Never copy another library's policy. The approval and controls modules alone support read-only progress with the unmodified tracker.

After generation replace the existing search and torrent mounts and add cleanup. Mount both approval and controls modules as in Server setup. Validate Compose and recreate Wizarrd. Keep the generated files private.

```yaml
- ./approvals/search.py:/app/abw/search.py:ro
- ./approvals/torrent.py:/app/abw/torrent.py:ro
- ./approvals/cleanup.py:/app/abw/cleanup.py:ro
```

The server checks the queue record, monitored library, client hash, category, directory, tag and state before acting. Cancellation stops the transfer first and checks it again. It sends `deleteFiles=false`. Keep cancelled records to protect the retained files from staging cleanup and to suppress automatic retries. Review those records and files before reverting or changing the tracker.

Run `test_controls.py` only in a disposable Wizarrd database copy with `PAGEWAVE_ISOLATED_FIXTURE=1` and an empty, network-isolated qBittorrent 5 instance on loopback port 8080 with temporary storage at `/torrent-complete`. It adds a synthetic torrent, exercises signed actions and removes the transfer.

## Upgrade from 7.8

Back up the Compose file, then replace the mounted `pagewave_approvals.py` with the 7.9 version. Keep the 7.8 import module, API overlay, pairing secret and policy mounts. Recreate the Wizarrd service. No additional port or credential is needed. The new signed `activity` action reads open transfers for monitored editions. It queries qBittorrent only while a torrent is queued or downloading. It matches the Wizarrd transfer tag locally. Credentials, links, paths and unrelated torrents stay on the server.

Wizarrd’s own tracking and verification tasks determine when a completed transfer is available. Pagewave checks import eligibility before signalling readiness. It caches eligibility for up to 30 seconds. The review and approval steps still recheck the files. If the client is unavailable, Activity displays the last recorded progress without a live speed or ETA.

## Upgrade from 7.7

Back up the database and Compose file. Keep the existing API overlay and pairing secret. Replace the mounted `pagewave_approvals.py` with the latest version and add the new `pagewave_imports.py` mount shown below. Recreate the Wizarrd service. Keep the existing automation rules. Confirm your configured torrent staging and library roots are correct before approving anything.

## Server setup

1. Back up the database and Compose file. Enable Wizarrd sign-in. Use a dedicated non-admin Wizarrd user named `pagewave-desktop-760`. Reserve that name exclusively for this integration. Generate an API key for that user. The overlay restricts the account's API key to the two series endpoints and signed release actions. Do not use an admin key.
2. Copy this directory into a private folder named `approvals` next to the Wizarrd Compose file. From that Compose directory, run the following with Python 3. Replace the container name if needed. If you already have a Pagewave 7.6 overlay, extract the currently running API as shown. Keep other mounts in place.

```sh
umask 077
docker exec pagewave-wizarrd cat /app/abw/api.py > approvals/source.py
python3 approvals/overlay.py approvals/source.py approvals/api.py
python3 -c "import secrets; open('approvals/pair','x').write(secrets.token_hex(32))"
```

3. Give the service user read access to these files. Add the following read-only mounts under the Wizarrd service's existing `volumes`. Replace any previous mount targeting `/app/abw/api.py`. Use a single Wizarrd worker because short-lived search results live in memory.

```yaml
- ./approvals/api.py:/app/abw/api.py:ro
- ./approvals/pagewave_approvals.py:/app/abw/pagewave_approvals.py:ro
- ./approvals/pagewave_controls.py:/app/abw/pagewave_controls.py:ro
- ./approvals/pagewave_singles.py:/app/abw/pagewave_singles.py:ro
- ./approvals/pagewave_imports.py:/app/abw/pagewave_imports.py:ro
- ./approvals/pair:/run/secrets/pagewave-approvals:ro
```

4. Validate the Compose file, recreate the Wizarrd service and check its health. Set both clocks correctly. The request clock tolerance is 90 seconds. Keep the pairing file private. Never commit it or enter it in chat.
5. In the Pagewave owner profile, connect the series API key under **My Library → Series → Missing books**. Select **Pair downloads** and enter the 64-character key from the private pairing file. See the [Windows guide](../../docs/guide.md#search-for-a-recording).

## Behaviour and maintenance

The **Missing books** route requires a missing volume in a monitored edition with an owned Audiobookshelf item. **Find a book** uses a separate catalogue choice for standalone books and series volumes. The server asks its configured torrent sources and retains the original releases. Pagewave receives display fields and short-lived choices. It cannot submit an arbitrary torrent link. Approval consumes the selection and queues a manual transfer. The server's import policy still applies. Only download and share authorised recordings.

The import service selects the completed download on the server. Approval uses a separate, single-use choice bound to that review, book and API user. The server compares verification data, the destination and file metadata again before invoking Wizarrd’s standard import with overwrite disabled. This metadata check does not hash the audio. The UI shows a relative destination. A successful import requests an Audiobookshelf scan, which can finish later.

Run `test_series_once.py`, `test_approvals.py` and `test_imports.py` only in a network-disabled disposable instance with the mounted modules, a writable temporary /data, FFmpeg and a copy of a populated Wizarrd database containing a missing English volume. The first test uses a stub downloader. The second uses a generated M4B, temporary staging and library folders and a stub scan callback. Never run the tests on your live database.

Before upgrading Wizarrd, disable automation, revoke the dedicated API key and review all overlays against the new server code. To roll back, restore the previous mounts and recreate the service. Rotate the pairing key and recreate the service to invalidate existing paired devices. Revoke the series key separately.

## Download allowance upgrade

For a paired 9.1 integration on Wizarrd 0.15.31, verify the [v9.4.0 Wizarrd archive and checksum](https://github.com/jetrocket1/pagewave/releases/tag/v9.4.0). Wait for active work to finish. Back up the database, Compose file and mounted approval module. Replace only the host file mounted at `/app/abw/pagewave_approvals.py` with the new copy and recreate the Wizarrd service. Upgrade Companion and clients. Open **Find a book** and compare the display with Prowlarr history. Restore the previous module and recreate that service to roll back.

The signed `allowance` request reads the grab limit, period and latest release grabs for configured Prowlarr torrent indexers. The app receives only display names, status, limits, remaining counts and relative seconds. No API key or raw download history leaves the server. Hourly and daily limits up to 1,000 are supported. The update leaves server limits unchanged. To set a local cap, use [Prowlarr's advanced indexer settings](https://wiki.servarr.com/prowlarr/quick-start-guide) and observe the source's rules.

## Search health upgrade

For a working Pagewave 8 installation on Wizarrd 0.15.31, back up your mounted module, Compose configuration and database. Verify the 8.1.0 Wizarrd archive checksum. Wait for approvals, imports and downloads to finish. Replace only the read-only mount source for `/app/abw/pagewave_approvals.py` with the supplied file. Validate Compose and recreate the Wizarrd service alone. Temporary searches are lost. Existing keys and the other mounted modules stay in place. Upgrade Pi Companion and the apps. To roll back, restore the backed-up file and recreate just Wizarrd.

Run `python -B tests/search_queue.py` from the source checkout for isolated tests. For the optional VPN indicator, run `sh vpn-health.sh VPN_CONTAINER WIZARRD_CONTAINER` on the Docker host with a user timer once a minute. It copies only Docker health into Wizarrd’s data directory. The app treats the reading as unknown after two minutes. Never mount the Docker socket in Wizarrd. The indicator reports container health, not proof of an external IP or tunnel route.


## Manual EPUB review

Use the v9.1.0 Windows installer and Wizarrd archive together. Follow the [reader guide](../../docs/wizarrd.md#review-an-epub) after setup. This upgrade assumes the paired Wizarrd integration, the search timer above and one shared household library. Leave automatic ebook downloads and imports off. Updating Pi Companion alone does not install this module.

1. Verify the release checksums. On the Pi, extract the archive privately. Run `python3 -B -m unittest test_epubs test_epub_review` inside the extracted wizarrd directory. These tests use disposable folders. Wait for active work to finish. Back up Compose, the database, the existing modules and the private search cache.
2. Copy the updated `pagewave_epubs.py` to the host directory mounted at `/data`. Copy `pagewave_approvals.py`, `pagewave_epub_review.py` and `pagewave_epub_place.py` to `~/.local/share/pagewave-wizarrd/epub-910/`. Replace the old approval mount and add the review mount. Leave the placement helper on the host. The web service needs no additional library mount.

   ```yaml
   - ./epub-910/pagewave_approvals.py:/app/abw/pagewave_approvals.py:ro
   - ./epub-910/pagewave_epub_review.py:/app/abw/pagewave_epub_review.py:ro
   ```

3. Inspect the supplied `pagewave-epub-place.service` and `.path` templates. Adjust the helper path, host root corresponding to Audiobookshelf’s `/audiobooks`, private staging directory and existing pairing file. The Linux user needs read access to staging, permission to add a sibling file, and the same pairing secret as Wizarrd. Audiobookshelf must be able to read owner-only files. The filesystem must support hard links and directory sync. Keep the library watcher enabled or rescan manually.
4. From the Compose directory with the example layout, create `data/pagewave-epubs/desk/requests` using `mkdir -p` with umask 077. Install both adjusted units in `~/.config/systemd/user/`. Validate and start them.

   ```sh
   docker compose config -q
   systemctl --user daemon-reload
   systemctl --user enable --now pagewave-epub-place.path
   docker compose up -d --no-deps --pull never wizarrd
   ```

5. Opt in with a private `data/pagewave-epubs/review.json` containing `{"torrentIds":[]}` for supported direct public catalogues only. Direct downloads contact those sites from Wizarrd. To allow torrents, add only explicitly approved numeric Prowlarr ebook indexer IDs to the array. The integration expects qBittorrent category `pagewave`, a shared `/torrent-complete` root and unique tags. It checks the listing again and refuses ambiguous or changed results. Run `systemctl --user start pagewave-epubs.service` and refresh the Windows report. No test download is required.

The helper accepts signed requests for 90 seconds. It checks audio names and sizes, hashes the staged EPUB and creates a new link with an exclusive destination. It refuses existing EPUB, MOBI, AZW3 or PDF files. A failed review does not delete transfers. Keep the entire cache private, including excerpts and review decisions. To disable, wait for pending work to finish, move `review.json` outside the cache and run `systemctl --user disable --now pagewave-epub-place.path`. For rollback, restore the previous Compose mappings, task and cached report, then recreate just Wizarrd.

## Optional post-import artwork (24.13)

Use the three cover files in the Companion archive with an existing pagewave-wizarrd container. It needs a persistent /data directory, the configured Audiobookshelf integration with cover upload permission, httpx, ffmpeg and ffprobe. The service runs as the existing container user. Keep the host service files private and use an existing Docker operator account.

Copy wizarrd/pagewave_covers.py to ~/.local/share/pagewave-covers/ and wizarrd/pagewave-covers.service and wizarrd/pagewave-covers.timer to ~/.config/systemd/user/. Run `systemctl --user daemon-reload`, then `systemctl --user start pagewave-covers.service`. Check the first run in the user journal and confirm the existing count before enabling `systemctl --user enable --now pagewave-covers.timer`.

Each cycle checks up to four new audiobooks. Originals are stored by item ID and SHA-256 in /data/pagewave-covers/originals. Back up this folder and jobs.db together. Review any submitting or check state manually before further uploads. Stop the timer with `systemctl --user disable --now pagewave-covers.timer`. To restore a previous image, copy the saved original to a file with the appropriate image extension and upload it in Audiobookshelf.
