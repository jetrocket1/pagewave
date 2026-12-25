# Discover and requests · Pagewave 24.1

The apps are public. Each server is invite-only. Downloading Pagewave grants no access to a host, library, catalogue or request queue. Update Companion first to enable these features. Existing accounts keep their request settings.

## For a listener

1. Accept your host's private invite, set your password and connect to their Pagewave Server. Use your own account on each device.
2. Open **Discover** from Home or Friends, or visit `/discover` on the host's HTTPS Friends address. Browse books available to your account, follow authors and series, or save an idea to your wishlist. Recommendations use your own ratings, listening history, genres, authors and series. Only books you can access are considered. Popular titles reflect activity in this library.
3. If your host enabled requests, search by title or author, or enter both manually. Catalogue search sends your query through the host's configured search service. Choose **Listen** or **Read** if the edition is available. For an eligible title, **Add to library** starts a checked request for one shared server copy. Confirm the format. If another listener already asked, join their request. A request can still need host review.
4. Choose **Audiobook**, **EPUB** or **Both** when reading is enabled. Both creates two independently tracked requests and uses two slots. Add a preferred narrator or edition notes as needed. Notes go to the host for manual review.
5. Check **My requests** or vote for an existing title. Other eligible listeners can see a title, author, format, preferred narrator and vote count on the ballot. Your identity stays off the ballot. Requests with private edition notes stay off it too.
6. Withdraw your vote while pending. Other votes remain. Withdrawal does not refund the rolling 24-hour allowance. When the host links an available copy, open it from the request if your access allows it.

## Finding your next book

- Start with a title or author. Check available copies before sending a request. Use the format controls to narrow the choices. A catalogue listing describes a work and may have no playable recording or available EPUB.
- Open **Upcoming and missing books** for series linked to books you can access. A gap in numbering is a suggestion. Different editions, short stories and collections can use different numbering. Following a series does not approve downloads.
- Trending uses the past 30 days of activity from listeners who opt in to contributing. At least two distinct contributors are needed for a title to appear. Turning off contributions removes your entries. Recommendations use your own library activity.
- External queries go to the configured services. With Shelfmark enabled, Open Library receives the search text too. Search allows ten submissions per account in ten minutes. If a catalogue is slow or unavailable, check the partial results before trying again. An empty partial result is inconclusive.

## Optional Shelfmark catalogue for hosts

Discover works with Wizarrd alone. For wider ebook coverage, Companion can also query Open Library through [Shelfmark](https://github.com/calibrain/shelfmark). Pagewave keeps a single request and fulfilment queue. Metadata-only installations send no downloads to Shelfmark. The following direct download setup is optional.

1. Run a separate authenticated Shelfmark instance on the Companion server. Version 1.9.1 was tested. Bind the container port only to `127.0.0.1:8784:8084`. Use private storage for its configuration and temporary files. No library mount, tracker credentials, download client or public route is needed.
2. Enable [API access](https://github.com/calibrain/shelfmark/blob/v1.9.1/docs/api-access.md) and generate a dedicated key. Treat it as an administrative secret. Save only the 64 lowercase hexadecimal characters in `~/.config/pagewave-companion/shelfmark.key` for the Companion service user with file mode `0600`. Keep it out of browser settings, release archives and logs.
3. Open **Pagewave Admin → Services → Discover catalogues** at home. Check Shelfmark status and try a known title. The server reads status and metadata, strips provider links and combines matching works. Distinct recording details are preserved. Successful metadata lookups are cached for five minutes. A failed source gets a one-minute pause.
4. To disconnect, remove the Companion key file and revoke the key in Shelfmark. Existing requests stay with Pagewave. Keep Wizarrd configured for recordings, verification, imports and source rules.

## Shelfmark direct downloads

On a configured server, sign in as the owner on the home network. Open **Discover → EPUB**, search by title and choose **Check Shelfmark · EPUB**. Check the author and Project Gutenberg edition number, then select **Download & verify**. This adds one shared server copy. Only approve editions you are allowed to download and share.

In **Pagewave Admin → Requests → Review requests**, check Shelfmark beside a pending request or expand **Shelfmark activity**. Friends use their usual request buttons on all platforms. The Shelfmark release selector is available in the updated home web interface. Native clients do not need the Shelfmark key.

- Wizarrd remains first for trusted requests. Only a completed search without an eligible edition can fall back. A matching author and title, existing per-format approval, listener access and a unique eligible edition are required. Notes, ambiguous editions, timeouts, incomplete results and submissions with an unknown outcome stay out of automatic fallback.
- Companion checks for an existing copy before submission and publication. EPUBs need readable English text, matching metadata and a supported size. An exact audiobook match receives an attachment. A standalone edition goes into a new tagged folder. Pagewave waits for Audiobookshelf to index the item before linking it.
- If a job needs review, check the transfer and library first. **Close review** releases the duplicate lock without submitting another download. Review any linked listener request separately. Failed files stay private.
- Audiobook service through Shelfmark is optional and off by default. When enabled, the LibriVox adapter checks reader preferences, section order, expected durations and decoded audio. This route sends a title to LibriVox and retrieves individual tracks from Internet Archive. No private tracker settings are used.

### Server setup

1. Back up Companion and Shelfmark settings. This integration requires Linux, a local shared Audiobookshelf library, the Pagewave Discover server configuration with a private staging directory on the library filesystem, and a current Gutenberg CSV from Wizarrd. The attachment route expects the Audiobookshelf folder to be mounted as `/audiobooks`. Confirm rights in your location before enabling a source.
2. Install Companion v24.1.0. The archive includes `shelfmark_source.py` for Shelfmark 1.9.1. Build a separate local image using the following Dockerfile with the plugin file beside it. Keep the previous image for rollback. Match the container user to the Companion service user. This example uses UID and GID 1000.

```dockerfile
FROM ghcr.io/calibrain/shelfmark@sha256:6dfa08d02fa72876f3420d39ab482dbe9613a09998d00048dd9ae26b5a297267
USER root
COPY shelfmark_source.py /app/shelfmark/release_sources/pagewave_public.py
RUN printf '\nfrom . import pagewave_public\n' >> /app/shelfmark/release_sources/__init__.py
USER 1000:1000
```

3. Create `~/.local/share/pagewave-direct` for Companion, mode `0700`. Bind only this private handoff folder to `/handoff` in the new container, alongside its existing private configuration and staging mounts. Keep the loopback binding, authentication and key from the catalogue setup. Shelfmark needs no access to the live library. The EPUB source uses the [Project Gutenberg mirror](https://www.gutenberg.org/MIRRORS.ALL) at `gutenberg.pglaf.org`.
4. Write `{"EPUB":true,"Audiobook":false}` to `~/.config/pagewave-companion/shelfmark-downloads.json` as the Companion user, mode `0600`. To enable audio later, install FFmpeg and ffprobe, set `PAGEWAVE_LIBRIVOX=1` in the Shelfmark container and set `Audiobook` to true in this file. Both switches are required.
5. Check **Admin → Services → Discover catalogues**. Test a preview without submitting a download. To return to catalogue-only service, wait until no orders are active, disable both formats and restore the previous container image. Keep the handoff folder and receipts until all jobs are accounted for.

## For the host

Open [Pagewave Admin](pagewave-admin.md) at home, then open listener management. Use the current Companion interface for invitations. Leave **Catalogue & requests** unchecked for listening only. Enable it individually and set a daily allowance. New invitations start with requests off. Access still requires an active account and a valid session. Changing a preset does not opt a new friend into requests.

- **Manual review** is the default. Check the requested format and edition. Review the queue, send a status update or link the correct available title. For manual EPUB requests use the separate download and import approvals. Never link an unrelated edition.
- **Automation & offline copies** appears on an existing listener. Enable requests, choose **Auto-approve eligible audiobooks**, **Auto-approve and import eligible EPUBs** or both, then enter one authorised pair per line, for example `Pride and Prejudice | Jane Austen`. The list applies to that listener alone. An empty list approves nothing.
- Only authorise recordings you can download and share. Torrent transfers may upload too. Matching ignores case and repeated spaces. Restricted libraries and edition notes require manual review. An approved audiobook request needs a unique matching edition, a strong eligible recording and successful checks. Servers with a configured local shared library can fulfil requests when the owner is signed out. Other installations still need a home owner session. An unavailable host or uncertain result can leave it waiting for review. Manual-only sources stay manual.
- **Offline copies** are separate. Select only the titles that listener may keep. A listener signs in through the HTTPS browser, opens the title and saves individual audio tracks or the EPUB if allowed. Native apps direct the listener to the browser. Revoking permission prevents subsequent exports. It cannot recall a file already saved.
- **Standalone EPUBs** belong in Audiobookshelf as EPUB-only items. Add the `Pagewave EPUB` tag. Use the configured shared library, or add the `Pagewave Friends` tag too in tag-based sharing mode. The reader must have access to the title and EPUBs. Attached EPUBs remain with their audiobooks.

Keep Admin, Wizarrd and download services private. Publish only the Friends HTTPS endpoint. [Set up invitations and remote access](friends.md).

## Trusted EPUBs

EPUB automation starts off. Each listener needs request access, EPUB reading access, the separate EPUB switch and a matching entry in the title list. Both automation switches share that list. Save the setting before the listener submits a new request. Existing requests keep their status. File export permission stays separate.

1. Sign in as the owner on the home network. Companion uses the current owner session and the existing paired Wizarrd EPUB scanner, review service and import helper. A missing session can leave a request waiting or needing review.
2. Pagewave looks for one matching shared audiobook. If **Both** is approved it can wait for audio acquisition and a subsequent EPUB scan. If an EPUB is already attached, Pagewave checks its presence and leaves it alone. A standalone import without an audiobook destination needs manual review.
3. The automatic route checks Standard Ebooks, Project Gutenberg and then Internet Archive. Internet Archive requires a public, unrestricted edition with a supported Creative Commons licence or public domain designation and a single public EPUB. Paid listings and torrent sources remain outside this route.
4. The staged preview must match the title and author, report English text, contain at least 500 words and fit the 32 MiB reader limit. The server checks trust again before authorising import. The existing helper verifies the destination and staged file and refuses to overwrite any existing ebook.
5. The request becomes **Available** when Audiobookshelf reports the attachment. Eligible requesters receive an inbox notification. If verification fails or a response is lost, check **Requests** and the EPUB review queue before acting. Pagewave does not repeat an uncertain download or import.

## Remove accidental starts

On Home, choose **•••** beside the audiobook, podcast episode or comic you started. On Fire TV, move focus to the dots with the remote and press Select. Choose **Remove from Continue** to keep your place. In Companion’s full-screen audiobook player, **•••** on the cover also opens Book options, including bookmarks and notes.

**Mark as DNF** means you decided to stop without finishing. **Mark as finished** moves you to the end after confirmation. **View details** lets you check the item without starting playback. Available actions depend on your connection and the server version.

To reverse a removal, open the item in Library and resume listening or turn a page. You can also use **Restore to Continue** where available.

Removing hides the item for your account while keeping its position, bookmarks, files and completion status. Refresh the other app while connected to the same server and account. A disconnected device can show older information until it reconnects. Local-only profiles do not share state.

## Hosting Discover

The optional local worker is for whole-library sharing. Keep the server configuration private. The host service needs read access to its own Audiobookshelf database and the exact library ID. Use a private, owner-only file named `~/.config/pagewave-companion/discover.json` with mode 0600. The fields are `library` (the configured shared library ID), `database` (absolute path to the Audiobookshelf database), `books` (the library root), `stage` (a private directory outside the library on the same filesystem) and `feeds` (the folder containing Standard.xml and Gutenberg.csv). Check both paths before enabling writes. Never put a password or API key in this file.

When a requested audiobook is also pending, the EPUB waits for it. For a standalone EPUB, the server checks Standard Ebooks and Project Gutenberg. It checks title, author, language and readable text before publishing a new folder. An existing file, an uncertain edition or an interrupted submission needs review. Attached EPUBs still use the configured import helper. Existing source, permission and offline limits remain in force.

## Search the narration

Open **Transcript** in the player or reader. Type a phrase and select a passage to seek. Wider screens can show the book and transcript together. Search covers the indexed portion of this recording. A new or replaced recording needs fresh indexing. Speech recognition can mishear words. Transcript access follows playback access. This requires a separately configured local audio worker. The app installer does not include speech models or automatically enable analysis.

## Smart Inbox on a larger server

The Inbox installer supports `--server`, `--workers 2` and `--scratch` with an absolute private SSD directory outside the library, Inbox and staging area. Wait for active imports to finish before switching workers. The worker adjusts new jobs to load, available memory and playback. It keeps final staging on the media disk for safe publication. If a runtime is unusual, check the chapter and narration findings before approving. A voice at both ends cannot prove that every chapter is present. Original files remain subject to separate cleanup approval.
