# Discover and requests · Pagewave 21.5

The apps are public. Each server is invite-only. Downloading Pagewave grants no access to a host, library, catalogue or request queue. Update Companion first to enable these features. Existing accounts keep their request settings.

## For a listener

1. Accept your host's private invite, set your password and connect to their Pagewave Server. Use your own account on each device.
2. Open Friends or visit `/discover` on the host's HTTPS Friends address. Browse books available to your account, follow authors and series, or save an idea to your wishlist. Recommendations use your recent books. Popular titles reflect activity in this library.
3. If your host enabled requests, choose **Request a book**. Search by title or author, or enter both manually. Catalogue search sends your query through the host's configured search service. Check available editions before asking for another copy.
4. Choose **Audiobook**, **EPUB** or **Both** when reading is enabled. Both creates two independently tracked requests and uses two slots. Add a preferred narrator or edition notes as needed. Notes go to the host for manual review.
5. Check **My requests** or vote for an existing title. Other eligible listeners can see a title, author, format, preferred narrator and vote count on the ballot. Your identity stays off the ballot. Requests with private edition notes stay off it too.
6. Withdraw your vote while pending. Other votes remain. Withdrawal does not refund the rolling 24-hour allowance. When the host links an available copy, open it from the request if your access allows it.

## For the host

Open [Pagewave Admin](pagewave-admin.md) at home, then open listener management. Use the current Companion interface for invitations. Leave **Catalogue & requests** unchecked for listening only. Enable it individually and set a daily allowance. New invitations start with requests off. Access still requires an active account and a valid session. Changing a preset does not opt a new friend into requests.

- **Manual review** is the default. Check the requested format and edition. Review the queue, send a status update or link the correct available title. For EPUBs use the existing separate download and import approvals. Never link an unrelated edition.
- **Automation & offline copies** appears on an existing listener. To trust them for particular audiobooks, enable requests, check **Auto-approve eligible audiobooks** and enter one authorised pair per line, for example `Pride and Prejudice | Jane Austen`. The list applies to that listener alone. An empty list approves nothing.
- Only authorise recordings you can download and share. Torrent transfers may upload too. Matching ignores case and repeated spaces. Restricted libraries, edition notes and EPUBs require manual review. Even an approved request needs an available home owner session, a unique matching edition, a strong eligible recording and successful checks. An unavailable host or uncertain result can leave it waiting for review. Manual-only sources stay manual.
- **Offline copies** are separate. Select only the titles that listener may keep. A listener signs in through the HTTPS browser, opens the title and saves individual audio tracks or the EPUB if allowed. Native apps direct the listener to the browser. Revoking permission prevents subsequent exports. It cannot recall a file already saved.
- **Standalone EPUBs** belong in Audiobookshelf as EPUB-only items. Add the `Pagewave EPUB` tag. Use the configured shared library, or add the `Pagewave Friends` tag too in tag-based sharing mode. The reader must have access to the title and EPUBs. Attached EPUBs remain with their audiobooks.

Keep Admin, Wizarrd and download services private. Publish only the Friends HTTPS endpoint. [Set up invitations and remote access](friends.md).

## Remove accidental starts

Use **Remove from Continue** or **Remove from In progress** on the item. For an audiobook open the book or bookmark controls. For podcasts open the episode options and for comics or manga open the volume details. Stop active playback first. Choose the restore action from the same place to bring it back.

This hides the item for your account while keeping its position, bookmarks, files and completion status. Refresh the other app while connected to the same server and account. A disconnected device can show older information until it reconnects. Local-only profiles do not share state.
