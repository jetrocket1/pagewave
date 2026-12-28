# Find a book and keep your place

These instructions cover Pagewave 26. Older clients can still read the library and sync progress. Update Companion and both players together to use the new controls.

## One title, two formats

From **Home → Find a book**, search for the title or author. With [shared audiobook requests](discover.md#shared-audiobook-requests), choose **Add to library** and follow all five stages under **My requests**. If your library has the audiobook and you can request ebooks, the same result offers **Play audiobook** and **Request EPUB**. With a private owner profile, the corresponding action saves the missing format privately. A book with two available formats has separate controls for listening and reading.

| What you see | What to do |
| --- | --- |
| Catalogue listing | Compare the author, volume, narrator and language. A listing alone supplies no file. |
| View in store | Open the seller’s page to check the edition. This has no effect on Pagewave downloads. |
| Review download | Review the actual source and your permissions. A transfer needs approval under the server’s policy. |
| Pending or approved | Keep the request open. You can follow its current step in **Requests**. |
| Acquiring or processing | Pagewave is checking a transfer, import or library scan. Avoid submitting another copy. |
| Check access | Ask the host to verify the linked format and sharing rules for your account. |
| Available | Open the indicated audiobook or EPUB from the request. |

A request for both formats uses two slots. Joining another reader’s vote keeps the existing shared request. A private owner request stays separate from the family ballot, even for the same title.

### Watch for a specific edition

Open **Requests → Watchlist**. Owners can find it under **My book requests**. Choose a title or series volume, enter the author, select the format and optionally name an audiobook narrator. Choose 7, 30, 90 or 180 days. Each account can keep up to 50 watches.

Pagewave looks for matches on the library shelf you can access when you visit. It groups new matches in your private Inbox at most once every seven days. No scheduled internet search, purchase or transfer runs for a watch. **Stop watching** removes it. Access changes can remove watches or hide previously visible matches.

### Compare two public editions

As the owner at home, open **Discover**, search the catalogue and choose **Compare with LibriVox** on a supported Standard Ebooks result. The confirmation explains which services receive the lookup. Compare chapter text with the recording link. The reader can skip title pages while a recording includes an introduction, so Chapter 1 can have different file numbers.

Pagewave checks title, author, language, chapter sequence, section count, runtime and evidence of an unabridged reading. A dramatisation, missing chapter or uncertain edition calls for review. The comparison leaves your library unchanged.

## Continue on another device

Sign in to the same account and open the same recording on both devices. This works with Pagewave Server or a connected home Companion. A direct home connection can ask for permission to send your Audiobookshelf session over local HTTP. Use that option only on a trusted home network.

| Device | Where to find **Continue on…** |
| --- | --- |
| Companion on phone, tablet or desktop | Open the audiobook player and choose **•••** for Book options. |
| Windows | Open **Player tools** in the audiobook player. |
| Android | Tap **•••** in the player. |
| Fire TV | Select **Book tools** in the player. |

If your account allows only one stream, **pause the first device before opening the book on the second**. This frees the stream for the receiver’s audio check. If another device is still playing, the normal stream limit applies.

1. On the receiving device, pause playback, choose **Continue on… → Receive here** and leave the panel open.
2. On the playing device, open **Continue on…** and choose the receiving device by the short label shown on its screen.
3. Choose **Accept and play** on the receiver. If the sender is still playing, it pauses to save its final position once the receiver opens the audio. The receiver checks that save before starting.

If the connection drops, check **Last confirmed save** before trying again. A timed-out handoff needs another invitation. Reading progress stays independent. **Continue on PC** in the older PC pairing mode is a separate control.

### Recover a position

Enable **Save chapter checkpoints from this device** on each player you want included. Open **Continue on…** for the last confirmed position and recent chapter saves. The history shows up to 12 recent checkpoints for this recording. Each account keeps at most 200 recent saves for up to 90 days. Clearing saved checkpoints clears the account history and stops current handoffs. It leaves your library progress in place.

After a large seek, use **Undo** to return. When an offline copy and the server both change, pause and reconnect. Preview each position before choosing. The previews leave progress untouched. If the server position moves during review, refresh and compare again.

- For streamed audio in Companion 26.7, choose **Compare positions** beside Resume. Preview each time, choose **Use device** or **Use server**, or choose **Decide later**. After choosing, the other time stays in Book options for up to seven days on the same login and recording. Clearing site data or signing out removes this recovery option.
- For downloaded audio, open **Downloads → Sync** and choose **Use device** or **Use server**. **Previous save** can restore the other position as a pending change.
- In Windows, open **Review positions** and apply your choices. **Player tools → Other position** can take you back.
- On Android and Fire TV, choose **Use Download**, **Use Device** or **Use Server**. **Later** keeps both. Look under **Continue on… → Other position** to reopen the alternate time.

## Check a trip

**Companion** — Open **Downloads → Plan a trip** on a personal device. Pick a book, journey length and speed. Then choose **Check offline files**. Pagewave checks the saved files and asks the browser to open the track at your starting position without playing it or changing your progress. If you see **Could not open saved audio**, try listening with the network off before relying on that browser. Save an attached EPUB separately from Book options. Repeat the check after changing your journey or files.

**Android and Fire TV** — Choose **Download → Plan a trip** for an estimate. After saving, open **Downloads**, then **Plan trip** on a phone or **Offline files → Plan a trip** from the downloaded player. Shared account EPUBs are saved separately from the reader. Direct Audiobookshelf downloads try to include the primary EPUB.

The planner shows listening time at your speed, remaining journey time, storage for a complete audio download and missing chapters along your route. File checks have limits. Before leaving, open the saved copy without a network connection, play the next chapter and open the EPUB. Reconnect before any displayed expiry. Keep unsynced copies until progress is confirmed.

## Admin review

At home, open **Pagewave Admin → Requests → Review requests**. Expand **Request history** to identify the stalled step. **Retry search once** applies to eligible failed lookups before a transfer was submitted. **Recheck existing transfer** checks an existing submission without sending it again. Review any uncertain receipt before taking further action.

On servers sharing a whole Audiobookshelf library with an updated Smart Inbox worker, put a file intended for a request under **Requests** inside Smart Inbox. Keep personal files in **Personal**. That folder is excluded from shared imports. With tag-based sharing, keep using manual review and verify the shared tag and listener access.

1. Open the pending or approved request and choose **Check Smart Inbox**.
2. Check the exact file, edition, language, narrator, length and tracks where available. Compare the eligible Pagewave listeners with accounts that have direct Audiobookshelf library access. Library access can be wider.
3. Choose **Link and publish** only when the file and audience are correct. A change in the file or access rules requires another review.
4. The request waits for the worker and library scan to confirm the same item. A missing receipt or failed verification requires review. Keep the original until the import is verified.

The optional worker and Wizarrd EPUB review helper are updated separately from Companion. See the [server guide](../pi/README.md) and [EPUB integration guide](../pi/wizarrd/README.md). A missing compatibility check on an older helper can leave an automatic EPUB import waiting for review.
