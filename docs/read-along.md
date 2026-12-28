# Reading with Audiobookshelf

Put a DRM-free, text-based EPUB in the audiobook's own folder, then rescan Audiobookshelf. In the item's file list, check the EPUB is primary. An “Audiobooks only” library treats e-books as supplementary. See [Audiobookshelf's e-book guide](https://audiobookshelf.org/docs/documentation/libraries/book-library/ebooks/).

Sign directly into the same Audiobookshelf account. The desktop library owner can choose **Sync now** and **Read from Audiobookshelf** in a synced book's menu. Pagewave imports the text on demand (up to 48 MiB) and leaves manually attached books alone. To change editions use Replace EPUB with a local file. Windows listener restrictions still apply.

On Android and Fire TV, look for **EPUB** in the library or open the player to check the full item record. Pagewave uses the primary file on that audiobook. A standalone e-book, a PDF or a supplementary file won't work.

## Android reader

Choose **Read** for silent reading, **Read and listen** for playback or **Read** inside the player. Swipe or use the page arrows. Tap the section title to skip to a different section. Use **Style** for size, type, spacing and paper. Reader text is extracted from the EPUB, so layout, illustrations and interactive content are omitted.

Choose **Download** in the player to save both files. Use **Downloads** to open the local copy. If only the audio succeeds, Pagewave tells you. To add text to an old download, sync your position first, then remove and download the book again. Removing a download removes the EPUB with it.

## Fire TV

Choose **Read** or **Read and listen**, or select **Read EPUB** in the player. The default book layout shows two facing pages. Choose **Contents** to jump to a section. Page numbers start over in each section and change with your type size. A short section can end with an empty facing page.

![Open book with two parchment pages and a ribbon, showing sample text in the Android emulator](images/tv-reader.png)

- Choose **Style** to switch between an open book and a single page, or change the paper, typeface, size and line spacing. **Subtitles** shows a short passage. Return with **Open book** or **Full page**.
- Select **Next** or **Prev** to move a whole spread. During playback the controls disappear after a few seconds. Left or Right then turns the spread. Up or Down brings the controls back. Back returns to the player.
- Choose **Follow** to highlight the passage on the active page and turn the spread automatically. To correct the timing, open **Auto ✓** and sync to the first line on the left or right page.

## Read along and switch devices

**Read and listen** follows playback. **Follow** in the reader can start tracking from your current listening position. **Auto ✓** opens the same menu to stop following, align the first line on screen with the current audio, or reset that correction. The active paragraph is highlighted. Manual page turns let you read independently. Corrections stay on this device unless you explicitly share a reading place for a matching edition.

Timing is estimated from the playback clock and the text in the corresponding section when chapter counts match. Otherwise Pagewave estimates from the entire book. Extra title pages, different editions or abridged narration can cause drift. Automatic turns and subtitles are not speech recognition.

For the same primary EPUB, Pagewave shares a fraction of extracted text through Audiobookshelf. Page breaks can differ by screen or edition. It leaves the Audiobookshelf web reader's own location marker alone. **Read** resumes the text and **Read and listen** uses the audiobook clock. Silent reading does not seek or finish audio. On Windows use **Read from Audiobookshelf** as the owner. Existing manual attachments stay local. Windows has its own **Follow audio** and **Sync here** tools.

Pause, close the reader and let it save before switching. Refresh the receiving library and reopen the title. After offline reading, reconnect to the original account and refresh. If two devices changed the reading position independently, reopen the online EPUB to choose a position. Avoid concurrent playback. Audiobookshelf has no atomic conflict lock. Companion on iPhone can read attached EPUBs. Open a book and tap the cover to find its reader.

### Continue at the same passage

In Pagewave 26.7, open **Continue reading** in the reader and choose **Save this page**. On the other device, sign in to the same Pagewave account, open the same attached EPUB and choose **Continue reading → Continue from saved passage**. The saved place uses the section and a position within its text, so a different screen size can show different page numbers. A supported timing correction travels with the passage. **Follow audio** stays a separate choice.

In **Friends**, open a shared EPUB and choose **Continue reading**. Save the line at the top of the reader. You can also open a standalone EPUB this way. Shared reader saves keep a matching timing correction from the player. The full player can share one manual correction. Multiple timing points already on Windows stay on that PC. Use the online reader to send or retrieve a page.

If the edition or extracted text differs, check the book before replacing the shared save. If someone moved it while you were reading, Pagewave asks you to check the newer save first. **Remove saved passage** leaves your local page and listening position alone. The server stores one manual place per account and book. It does not upload the book text or share this place with listening groups.
