# Discover and requests

The apps are public. Each server is invite-only. Downloading Pagewave grants no access to a host, library, catalogue or request queue. Update Companion first to enable these features. Existing accounts keep their request settings.

## Find a book

Open **Home → Find a book** and search by title or author. On accounts with both formats, switch between **All**, **Audiobook** and **EPUB**. When a complete set of results is available, Pagewave can switch formats without another catalogue lookup. Limited results and unavailable sources are labelled.

In 26.7, Companion, Windows, Android and Fire TV show local library matches as you type. Check the title, author and series, then play or read an accessible copy. Choose **View request** for an existing request when available. Submit the search to check the wider catalogue.

Compare the author, narrator, length and series number. A cover may be an illustration when the catalogue has no picture. Choose **Compare editions** where available, or select a name under **All narrators**. Leave the narrator filter on **All narrators** to let Pagewave select a complete recording for an eligible shared audiobook.

On Fire TV, use the keyboard’s search key. You can also dismiss the keyboard, move right at the end of your search and select **Search**. The first result receives focus. Press Back to return to your previous list.

## Manage a stalled request

Open **My requests** on Windows, Android or Fire TV. The action appears below the progress bar when your server confirms it is available. Select the book on Android or Fire TV. On Windows, select the action directly.

| Action | What happens when you confirm |
| --- | --- |
| **Cancel search** | Stops the search and scheduled retries before a download starts. |
| **Cancel and remove** | If a download is still waiting for peers, Pagewave stops it and checks for unused partial files. Admin activity records what was removed or kept. |
| **Remove request** | Clears an ended request from your queue. Your library stays intact. |
| **Leave request** | Removes your vote from a shared request. Other listeners keep their request. |

Choose **Keep request** to leave everything as it is. If a download starts moving again or the server cannot confirm its status, the request stays visible. Older servers continue to show their existing controls. The v26.2.1 app update requires server support for these new actions.

## Shared audiobook requests

Update Companion first, then Windows, Android and Fire TV. In a browser, reload the page. Sign in to the same Pagewave server on each device. A home owner using Audiobookshelf directly needs to link Companion first.

1. From **Home → Find a book**, enter a title or author. Check the author and volume. On supported servers Pagewave chooses a matching full recording for you. For a specific voice, use the narrator filter.
2. Choose **Add to library** once. With automatic audiobook approval enabled, this submits the request immediately. Choose **Join request** if someone already asked for that edition. Existing library copies open directly.
3. Open **My requests** to follow the book. The server keeps working after you close the screen. Reopen it on another device to see the same request.
4. When the book is ready, open it from your request. The server keeps one shared copy. Choose an offline download separately on a device that allows it.

| Stage | What is happening |
| --- | --- |
| Approval | Pagewave checks request permissions, the rolling allowance and the host’s rules. |
| Search | Pagewave matches the edition and checks the recording. A scheduled retry keeps your place. |
| Download | The bar shows the percentage reported by the download service when available. An animated bar means the amount is unknown. |
| Import | The server verifies the recording and waits for the library to index it. |
| Ready | The file is in the library and your account can open it. |

**Needs review** means the host needs to check the match or transfer. Keep the original request. **Check library access** means the file could not be opened with your permissions. A completed transfer alone cannot unlock a title. If the connection drops, leave the screen open for a retry or reopen **My requests**.

### Host setup

In home **Pagewave Admin → Requests → Review requests**, set **Automatic approval** to **Audiobooks**. This applies to eligible new audiobook requests, including your own. Each listener still needs **Catalogue & requests** and a remaining allowance. Limited accounts, special instructions and uncertain matches can require review. Existing pending requests and private reminders stay as they are. **Individual rules** restores per-listener approval rules. **Audiobooks and free EPUBs** also permits eligible free EPUB imports. Enable only the formats and sources you are authorised to use.

### Automatic recording checks

A shared request can try up to three standard English recordings of the same title and author. It skips duplicate catalogue entries. Filters and explicit edition requests keep the selected recording. A tracked gap can use its numbered series even if the catalogue also lists an unnumbered collection. Pagewave still checks the library before sending a transfer.

On a compatible server the host can enable **Check missing narrator or runtime after download**. This is off by default and uses the existing runtime-check setting. Pagewave prefers confirmed listings. If only the runtime is missing, a single M4B with an independently credited narrator can download for measurement. For other missing credits, Pagewave can try one exact title and author match with a plausible size and reported seed. Transfer sources may also upload data.

For that provisional recording, Pagewave checks each track’s embedded credits, decodes the audio and totals the running time. The tolerance is 0.5% with a one-minute minimum and five-minute maximum, capped at 2% for short recordings. A different recording, missing credits, damaged audio or an incomplete track list keeps the book out of the library. Open **Request & VPN log** in the home admin panel to see the result.

Some recordings have different UK and US titles. For a known pair of catalogue entries, Pagewave checks the US edition against the file’s title, author, narrator, unabridged album and series position. The running time must match that edition within one minute. The library keeps the requested title and records the imported edition’s identifier.

The optional daily checker fills missing metadata, cover art and series information for new audiobooks and standalone EPUBs. See [Check new imports each night](../pi/README.md#check-new-imports-each-night).

## Private owner requests

With Friends enabled, sign in to Pagewave at home or use a linked owner device. In the browser, open **Friends → More → Private list** when sharing is enabled. Otherwise use **Requests**. For a phone shortcut, bookmark `/discover#request` on your Pagewave Friends address. You can also start in **Pagewave Admin → Requests → My book requests** at home.

1. Enter a title and author. Choose **Audiobook**, **Ebook (EPUB)** or **Both formats**. Select **Save request**. Both formats creates two entries. Saving the same title, author and format again reuses the entry. The list holds 100 items.
2. At home, open **My book requests**. **Find audiobook** fills in the title. Run the search, check the author, narrator and edition, then approve a recording you are entitled to download. For **Find EPUB**, check the source, language and edition. Review the EPUB before importing. Some standalone editions open at the source.
3. Use **Refresh list** for a new snapshot. Home Companion shows matching individual audiobook transfers by title and author. Check **Transfers & imports** for full details. For EPUB progress and import, reopen **Find EPUB**. **In your library** means the title, author and format match a visible library item. Confirm the edition if there are multiple versions.
4. **Remove** clears the saved entry. It leaves active transfers and files alone.

The owner list is separate from listener requests and votes. Saving a private reminder on a linked device never authorises downloads or opens the home administration tools. Requests remain on the server across sign-ins. The browser shortcut uses the existing Pagewave connection and requires the updated Companion.

## For a listener

See [Find a book and keep your place](reading-across-devices.md) for the format buttons in Pagewave 26, request stages, private watchlist and Smart Inbox review.

1. Accept your host's private invite, set your password and connect to their Pagewave Server. Use your own account on each device.
2. Open **Find a book** from Home or **Discover** from Friends, or visit `/discover` on the host's HTTPS Friends address. Browse books available to your account, follow authors and series, or save an idea to your wishlist. Recommendations use your own ratings, listening history, genres, authors and series. Only books you can access are considered. Popular titles reflect activity in this library.
3. If your host enabled requests, search by title or author, or enter both manually. Catalogue search sends your query through the host's configured search service. Choose **Listen** or **Read** if the edition is available. For an eligible title, **Add to library** starts a checked request for one shared server copy. Check the format before choosing it. If another listener already asked, join their request. A request can still need host review.
4. Choose **Audiobook**, **EPUB** or **Both** when reading is enabled. Both creates two independently tracked requests and uses two slots. Add a preferred narrator or edition notes as needed. Notes go to the host for manual review.
5. Check **My requests** or vote for an existing title. Other eligible listeners can see a title, author, format, preferred narrator and vote count on the ballot. Your identity stays off the ballot. Requests with private edition notes stay off it too.
6. Withdraw your vote while pending. Other votes remain. Withdrawal does not refund the rolling 24-hour allowance. When the host links an available copy, open it from the request if your access allows it.

## Understanding search results

Open **My requests** to follow a book from search through edition review, download, verification and library availability. A host review means your request is saved. Check the in-app inbox for updates. The host sees service details privately.

With the v24.11.1 server update, Pagewave checks the release listing for an explicit narrator credit and duration before automatic approval. The name must match the catalogue and the duration must be within 0.5% (at least one minute and at most five minutes of tolerance). A missing narrator credit, conflicting time or possible split edition needs review. The optional [automatic recording check](#automatic-recording-checks-in-2611) can measure a missing duration on a qualifying download. A listing can be inaccurate, so file checks still run after transfer. Manual sources still require host approval.

When a standard recording also appears under GraphicAudio, Pagewave checks its series membership, volume, language, author, narrator, date and runtime. It hides the misplaced gap only when both records identify the same standard recording and the extra entry is unused. Original records, real adaptations and listening progress are preserved.

A high match score measures the listing against the book. A recording may still lack the narrator or duration, be one part of a set, or share an ID with another edition. Check those details before selecting a recording. A partial result means at least one source did not finish. The others can still supply useful matches. Open the summary to see individual responses. A retry time is the earliest local recheck. The source may still be unavailable then.

- On the home network, open **Admin → Requests → Search diagnostics** for the latest 30 reports. Reports include titles, source names, counts and reasons. The server keeps up to 500 reports for seven days. Search choices are separate and normally expire after ten minutes. **Searches** can reopen recent searches for 24 hours.
- **Retry failed sources** keeps successful results while the search is current. Expired results may require a fresh search and a new selection. No refresh approves a transfer.
- For approved audiobook requests with no matches, an empty or temporarily interrupted lookup can be checked again after five and ten minutes within the original 30-minute window. Partial matches go to review. An uncertain submission is checked against its receipt. Check Activity before making a new approval. Hosts can still review manual-only sources separately.

Hosts upgrading from 24.10.1 should install the two-module Wizarrd update while idle, followed by Companion and the apps. The incremental package is for existing Pagewave integrations on AudioBook Wizarrd 0.15.31.

## Comparing editions

Discover filters labelled podcasts and likely aftershows from audiobook results. A missing duration or narrator alone won’t hide a book. Check the narrator and running time before choosing an edition.

- Try “Mistborn book 4”, “Wax and Wayne #1” or “book 3 of The Horus Heresy”. Discover uses series numbering when available. Check the series name and number on the result, especially if several authors use the same series name.
- On Windows or Companion, open **Compare editions** under a result. On Android and Fire TV, select the title to compare editions. Use the narrator selector to filter existing results without a new search.
- A strong match describes how well the catalogue entry matches your search. Check the narrator, edition, language and runtime. Split recordings, dramatisations and abridgements are labelled when the listing identifies them. A catalogue match cannot guarantee availability or completeness.
- Choose **Check with Open Library** to compare a title and author with an independent catalogue. This optional check sends those two fields to Open Library and uses one search. It cannot confirm audio, grant permissions or trigger a request.
- Automated fulfilment holds split recordings for review and checks reported durations against the chosen edition. Imported audio is checked against its expected length before a request is marked available. Existing approval and access settings continue to apply.

## Finding your next book

- Start with a title or author. Check available copies before sending a request. Use the format controls to narrow the choices. A catalogue listing describes a work and may have no playable recording or available EPUB.
- Open **Upcoming and missing books** for series linked to books you can access. A gap in numbering is a suggestion. Different editions, short stories and collections can use different numbering. Following a series does not approve downloads.
- Trending uses the past 30 days of activity from listeners who opt in to contributing. At least two distinct contributors are needed for a title to appear. Turning off contributions removes your entries. Recommendations use your own library activity.
- **Audiobook** searches Wizarrd’s recording catalogue. **EPUB** checks the server’s local English-language Standard Ebooks and Project Gutenberg feeds. **All** checks both when configured. If a result is missing, use the manual request form. The search allowance is ten submissions per account in ten minutes. External catalogue searches send the query to the configured service.
- Select an edition to keep its details with the request. For a particular recording, compare the narrator, running time, subtitle and release date. Catalogue listings still need availability and file checks.

## Edition checks and retries

The host can check the last search for each format under **Pagewave Admin → Services → Discover catalogues**. Companion builds its EPUB index on the first lookup from the feeds configured in the host’s private Discover settings. Existing requests remain valid. Shelfmark is no longer used.

After approval, a complete search with no candidate can run again after five minutes and then ten more minutes, within the original approval window. The second audiobook search adds the author. A requested narrator is checked before deciding whether an edition is ambiguous. Different recordings and different EPUB catalogue entries keep separate identifiers. If the edition changes, a result is uncertain or a source returns an incomplete search, check the request manually. A lost download receipt never triggers a second submission. Existing permissions, source limits and manual-only providers still apply.

## For the host

Choose **Discover** from Home or **Downloads** in Admin. Choose a title and compare the narrator, duration and format. **Find recording** checks the selected edition directly. **Back to results** returns to the same search. For EPUBs, check the author and edition in the returned free listings before approving. Formats have separate availability and approval rules.

**Listen** and **Read** open library items. **Listed in Wizarrd** means a catalogue entry exists. Look in Activity for import status. When choices expire, refresh and check the edition again. A review does not start a download.

## Imported artwork

Hosts using the optional cover service get a check for newly indexed audiobook files. It uses the Audible UK provider in Audiobookshelf. This sends the ASIN or title and author to the provider. The first scan excludes existing books. A new arrival waits at least ten minutes. A matching UK ASIN or a unique match with publisher, language, subtitle and narrator evidence is required, alongside title, author, runtime and abridgement checks. The worker saves the previous image privately before uploading the full-size square JPEG. If the provider is uncertain, the original remains in place.

## Request permissions

Open [Pagewave Admin](pagewave-admin.md) at home, then open listener management. Use the current Companion interface for invitations. Leave **Catalogue & requests** unchecked for listening only. Enable it individually and set a daily allowance. New invitations start with requests off. Access still requires an active account and a valid session. Changing a preset does not opt a new friend into requests.

- **Manual review** is the default. Check the requested format and edition. Review the queue, send a status update or link the correct available title. For manual EPUB requests use the separate download and import approvals. Never link an unrelated edition.
- **Automation & offline copies** appears on an existing listener. Enable requests, choose **Auto-approve eligible audiobooks**, **Auto-approve and import eligible EPUBs** or both, then enter one authorised pair per line, for example `Pride and Prejudice | Jane Austen`. The list applies to that listener alone. An empty list approves nothing.
- Only authorise recordings you can download and share. Torrent transfers may upload too. Matching ignores case and repeated spaces. Restricted libraries and edition notes require manual review. An approved audiobook request needs a matching edition, an eligible recording and successful checks. Servers with a configured local shared library can fulfil requests when the owner is signed out. Other installations still need a home owner session. An unavailable host or uncertain result can leave it waiting for review. Manual-only sources stay manual.
- **Offline reading and podcasts** is a separate [host setting](../pi/README.md#pagewave-offline) for device copies. It does not approve requests or export original files.
- **Offline copies** are separate. To allow in-app downloads of every playable audiobook, choose **Listeners → Manage listeners → Allow all playable audiobooks** in Admin at home. Individual selections also grant file exports. Select only the titles that listener may keep. A listener signs in through the HTTPS browser, opens the title and saves individual audio tracks or the EPUB if allowed. [Pagewave Offline](../pi/README.md#pagewave-offline) also saves approved audiobooks inside Companion, Windows, Android and Fire TV. Revoking permission prevents subsequent exports. It cannot recall a file already saved.
- **Standalone EPUBs** belong in Audiobookshelf as EPUB-only items. Add the `Pagewave EPUB` tag. Use the configured shared library, or add the `Pagewave Friends` tag too in tag-based sharing mode. The reader must have access to the title and EPUBs. Attached EPUBs remain with their audiobooks.

Keep Admin, Wizarrd and download services private. Publish only the Friends HTTPS endpoint. [Set up invitations and remote access](friends.md).

## Trusted EPUBs

EPUB automation starts off. Each listener needs request access, EPUB reading access, the separate EPUB switch and a matching entry in the title list. Both automation switches share that list. Save the setting before the listener submits a new request. Existing requests keep their status. File export permission stays separate.

1. Sign in as the owner on the home network. Companion uses the current owner session and the existing paired Wizarrd EPUB scanner, review service and import helper. A missing session can leave a request waiting or needing review.
2. Pagewave looks for one matching shared audiobook. If **Both** is approved it can wait for audio acquisition and a subsequent EPUB scan. If an EPUB is already attached, Pagewave checks its presence and leaves it alone. A standalone import without an audiobook destination needs manual review.
3. The automatic route checks Standard Ebooks, Project Gutenberg and then Internet Archive. Internet Archive requires a public, unrestricted edition with a supported Creative Commons licence or public domain designation and a single public EPUB. Paid listings and torrent sources remain outside this route.
4. The staged preview must match the title and author, report English text, contain at least 500 words and fit the 32 MiB reader limit. In Pagewave 26, automatic attachment also needs reader compatibility, an English unabridged recording, complete track times, plausible reading speed and consecutive matching numbered chapters. Older review helpers and uncertain matches require owner review. The server checks trust again before authorising import. The helper verifies the destination and staged file and refuses to overwrite any existing ebook.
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
