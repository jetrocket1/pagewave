# Pagewave user guide

[Overview](../README.md) · [Latest downloads](https://github.com/jetrocket1/pagewave/releases/latest) · [Android and Fire TV](firetv.md) · [Pagewave Connect](connect.md) · [Get help](https://github.com/jetrocket1/pagewave/issues)

This guide covers the Windows app. To take a book with you, [pair your phone or TV](connect.md#pair-your-phone-or-tv) or [sign in to a server directly](firetv.md#listen).

- [Install or update](#install-on-windows)
- [Import your audiobooks](#import-your-audiobooks)
- [Customise Pagewave](#customise-pagewave)
- [Read along with an EPUB](#read-along-with-an-epub)
- [Look up characters and their relationships](#character-codex)
- [Search bookmarks, plan a finish or make a quote card](#reading-desk)
- [Discover a book on your shelves](#smart-shelves-and-discovery)
- [Listen while you work or fall asleep](#listening-tools)
- [Zoom in on the waveform](#waveform-and-fine-seeking)
- [Plan a session or recover your place](#plan-a-session)
- [Find missing books with Wizarrd](wizarrd.md) · [Manage a download](#control-a-download) · [Approve an import](#review-an-import)
- [Track books, series and goals](#ratings-series-and-statistics)
- [Stream or download](#connections)
- [Use keyboard shortcuts](#keyboard-shortcuts)
- [Back up or remove Pagewave](#storage-and-backups)

## Comics and manga

Open **Library → Comics** on Windows, Android, Fire TV or Companion. At the top of the shelf, look for the cover, title and page number of your most recently read unfinished comic or manga. Choose **Continue reading** to open its saved page. The card updates as you read and disappears when no unfinished volumes remain.

Comics sits alongside Audiobooks and Podcasts. On Home, **Continue reading** reopens your latest unfinished issue. If there is no issue in progress, the shortcut opens the shelf.

Owners can enable [online reading for Friends](friends.md#shared-comics-and-manga) at home in **Comics → Inbox**. This shares every published volume with all active friends. Only the owner can import, download, edit or save offline. Each reader has separate progress, bookmarks, ratings and viewing preferences.

### Add volumes

Copy your own DRM-free files into the private **Pagewave Inbox** share. The importer looks for these two folders.

```text
Pagewave Inbox/
  Comics/
    Night Crossing Issue 01.cbz
    Night Crossing Issue 02.cbr
  Manga/
    River Lights Vol 01.pdf
    River Lights Vol 02/
      001.jpg
      002.jpg
```

- Use one file per volume or a folder of numbered JPEG, PNG or WebP pages. CBZ is the preferred format. CBR and CB7 need a compatible 7-Zip installation. PDF pages are rendered with MuPDF. Image EPUBs follow the spine. Text and interactive layouts are omitted. For audiobook attachments keep ordinary EPUBs outside these two folders.
- Allow two minutes for copies to settle. Open **Comics → Inbox** at home to see waiting items, verification and errors. Choose a cover and **Confirm details** if the series or issue number needs review. **Edit details** can correct an existing volume. Use **Recheck** after fixing a blocked file.
- Embedded ComicInfo metadata in CBZ, CBR and CB7 files and numbered filenames help group volumes. Identical rendered pages are detected as duplicates. Pagewave can check that pages decode, but cannot tell if the publisher's original is missing a page.
- Pagewave keeps your originals and creates an optimised private reading copy on the media drive. The first page becomes the cover. Keep your originals for archival quality. No media files are added to the settings backups.

### Automatic comic matching

Give each issue a series name and number, for example `Comics/Night Crossing #12 (2026).cbr` or `Manga/River Lights/Vol 03.cbz`. Use a separate folder for each volume of loose pages. Include the correct writer and issue number in ComicInfo.xml when possible.

- Companion checks new copies after two minutes, reads the pages, generates a cover and compares names, numbers, embedded credits and the existing shelf. A clear numbered match with a creator is published automatically. When sharing is enabled, this makes it immediately visible to active friends.
- If credits are missing, an optional lookup sends the inferred series and issue or volume number to Apple Books. Manga may also use Open Library. A year in the series name can be part of the query. Pagewave checks the year locally where supplied. Pages, covers, reader details and file paths stay on your server. Catalogue credits can include illustrators.
- Exact page duplicates are skipped. Different copies with the same series and number, unnumbered specials, chapter collections, page-count discrepancies and ambiguous or unavailable results stay private. On home Companion, open **Comics → Inbox → Confirm details** and select a cover to see why. **Recheck** retries interrupted catalogue lookups and blocked files. Check alternate editions before publishing them.
- Existing approvals, private reviews, reading history and original files stay intact. Downloads from an OPDS source still require their own review. This automation applies to local Inbox copies.

### Read and discover

Choose a series, open a volume and select **Read**. The full page opens with the controls hidden. Tap the centre, press Enter on the page or use Select on the TV remote to show them. Tap either edge, swipe or use the arrow keys to turn pages. Use **View** for a two-page spread, vertical scrolling, zoom or reading direction. Manga starts right-to-left.

Drag the page slider to preview another part of the volume. Release it to jump, or pick a nearby page from the thumbnail strip. Use the bookmark button to save or remove a page. Select the tick on the last page to finish the volume.

Page, bookmarks, completion, personal ratings and series preferences sync through Companion. Reopen the shelf to fetch changes from another device. If another reader session changed the position while this one was offline, the server keeps the newer saved position. Use **Save offline** on private devices only. Open the shelf while signed in before disconnecting. Saved pages are local to that app or browser, may be evicted, and do not provide a separate offline login. **Saved** lets you change the device budget. Remove offline copies before lending a device.

**Discover** highlights gaps between numbered volumes and recommendations from your own library. Choosing **Open Library** sends the typed title to [Open Library](https://openlibrary.org/dev/docs/api/search). Results are catalogue suggestions and might include other types of books. The wish list is private. Adding a title never starts a download.

### Find and download a volume

On the home network, the owner can use **Comics → Discover → Downloads** when the host has configured a compatible source. A search sends the typed title to the displayed service. Select **Review**, check the title, file type and size if known, then choose **Comics** or **Manga**. Only select **Download to Pi** for material you are authorised to download. Results expire after ten minutes.

The Pi checks one volume at a time. After verification, choose **Review import** or open **Inbox**. Preview the pages with **Read**, then use **Confirm details** to check the series, issue number and reading direction before saving to your private shelf. This creates a reading copy and discards the temporary transfer. **Save offline** separately stores pages on your current device.

### Host setup

For optional downloads, put one HTTPS OPDS search URL with a literal `{q}` query placeholder in `~/.config/pagewave-companion/comics-opds` on the Pi. Only use a source you trust. For example, replace the placeholder domain and path in `https://catalogue.example/opds/search?query={q}` with your provider’s search endpoint. Keep this file private and omit credentials. Reopen Comics after configuring the source.

Pagewave supports Atom and JSON publication results with direct [open-access acquisition links](https://specs.opds.io/opds-1.2.html) on the same public HTTPS host. It offers CBZ, PDF and image EPUB files up to 1.5 GiB. Redirects, paid listings, DRM, sign-in flows and arbitrary download URLs are unsupported. If the source is missing or incompatible, the private Inbox and Open Library wish list remain available.

Install Companion and update the Smart Inbox worker together. Use the private managed disk layout below, with the Inbox and reading directory as siblings. Keep both outside all shared libraries. Use the same service account as Companion. On Raspberry Pi OS the renderer needs Python Pillow, defusedxml, MuPDF tools and 7-Zip with RAR support for CBR. Check that `mutool` and `7z` are available. Only enable this for trusted local uploads.

```sh
# Replace this path with the parent of the existing private Pagewave Inbox.
disk=/path/to/media-disk
( set -eu
  umask 077
  test -d "$disk/Pagewave Inbox"
  mkdir -p "$disk/Pagewave Inbox/Comics" "$disk/Pagewave Inbox/Manga" "$disk/Pagewave Comics"
  printf '%s\n' "$disk" > "$HOME/.config/pagewave-companion/comics-storage"
)
```

Companion checks for the new configuration automatically. Refresh the app. The background importer prepares one item at a time and stops below 2 GiB free on the media disk. For stability it limits a volume to 1,200 pages and 1.5 GiB of source page data. Large or protected files may need conversion before importing. To migrate, preserve the **Pagewave Comics** directory alongside your media and adjust the disk path on the new host.

## Install on Windows

Pagewave runs on Windows 10 version 1809 or later and Windows 11, on x64 PCs with .NET Framework 4.8 or later.

1. Open the [latest release](https://github.com/jetrocket1/pagewave/releases/latest). Under **Assets**, choose the file ending in `Setup-x64.exe`. The `.sha256` file is a checksum. Skip the automatic **Source code** archives. The separately named **Pagewave-…-Pi.tar.gz** package is for Raspberry Pi.
2. Close Pagewave if it is running. Launch the installer, choose whether to add a desktop shortcut and select **Install**.
3. Open **Pagewave** from Start. Use the same Windows account to keep your previous library, even if you used a portable build.

The installer is unsigned. Windows may show an unknown-publisher warning. To verify the download, open PowerShell in the folder where you saved the installer and run the command below. Compare the hash for your file with the matching `.sha256` on the release page.

```powershell
Get-FileHash .\Pagewave-*-Setup-x64.exe -Algorithm SHA256
```

### What setup installs

Setup installs Pagewave for your Windows account, by default under `%LOCALAPPDATA%\Programs\Pagewave`. Keep the PC online if prerequisites are missing.

- If needed, setup installs [Microsoft Edge WebView2 Evergreen Runtime](https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution).
- If either FFmpeg or FFprobe is missing from PATH, setup downloads [Gyan’s FFmpeg 9.1 essentials build](https://github.com/GyanD/codexffmpeg/releases/tag/9.1), verifies its SHA-256 hash and installs both tools in Pagewave’s folder.

### Updates

Pagewave v1.3.0 and later check the public GitHub repository at launch and every 24 hours while open. No GitHub account or token is required. These checks send no library data, account credentials or listening history.

1. Select **Settings → Pagewave → Updates** at the bottom left to turn automatic checks on or off, or choose **Check now**.
2. When a version is available, review the release notes and select **Download update**. You can keep listening. Pagewave checks the size and SHA-256 digest against GitHub and keeps the download in memory until you quit or open setup.
3. Select **Open setup and close** when ready. Pagewave saves your library and position, verifies the file again and opens the installer. Complete setup and open Pagewave from Start.

If you’re on v1.2.0 or earlier, run the [latest installer](https://github.com/jetrocket1/pagewave/releases/latest) once to get the updater. A failed check or download leaves your current installation in place.

## Import your audiobooks

Drag files or a folder onto the library, or choose **Add books**. The folder picker may mention uploading. Pagewave processes local imports on your PC and leaves the audio in its original location. Keep external drives connected while listening.

![All books with listening progress, favourites and ratings](images/library.png)

- **Play or resume** by using the play button on a cover. Click the cover for chapters and book details. The title in the bottom player opens the current book’s chapter list. Close the app normally to save your position.
- **Organise** with **Create a shelf** and **Edit shelf**. A book can belong to multiple shelves. Use **⋯ → Edit book** to edit its title, author, narrator, series and volume.
- **Add cover art** before importing. Pagewave reads embedded art, a matching image such as `Book.jpg` alongside `Book.m4b`, or `cover.jpg` in a book’s folder.

## Browse by genre

- **Windows** · Open **My Library → All books → Genres**. You can still search, apply filters and group the results by series.
- **iPhone Companion** · Open **Library → Genres**. Swipe the row sideways to see more genres.
- **Android and Fire TV** · Open **Genres** in the library and select a genre by touch or with the remote.

Each count shows how many books in your library have that genre. A book tagged both Fantasy and Adventure appears in both groups with the same progress, bookmarks and rating. **Uncategorised** collects books without a genre. Choose **All genres** to clear the selection.

After updating, refresh your server library to bring in its genre tags. For local books on Windows, open **Edit book** and separate genres with semicolons, for example `Fantasy; Adventure`. If Audiobookshelf manages your metadata, edit the genres there and sync Pagewave.

### Owner genre tags

The configured Companion owner can add private genre tags to Audiobookshelf books. These appear alongside the original genres after a refresh. They stay in Pagewave on the Pi and do not change Audiobookshelf, shared library permissions or the audiobook files.

- **Windows** · Sign in as the library owner, open a book’s **… → Genre tags** and connect to Pi Companion if prompted.
- **iPhone Companion** · Open **Library → Genres → Edit tags** and choose the book.
- **Android and Fire TV** · Sign in to the same Audiobookshelf account, allow the Pi Companion connection on your trusted network and refresh the library. Open **Genres → Edit tags** and choose a title.

Enter up to 12 tags of 40 characters each, separated by semicolons, for example `LitRPG; Progression Fantasy`. Clear the field and save to remove your custom tags. **All genres** and **Uncategorised** are reserved. If someone edited the same tags on another device, refresh before saving again. Guest and Friends connections cannot edit owner tags.

## Listener profiles

Select your avatar or name at the upper left, or choose **Settings → Personalisation → Profiles**. Your original library becomes the Owner profile. Before migrating an existing library, Pagewave keeps a copy in `%LOCALAPPDATA%\Bookrest\before-profiles.json`. Keep this file private.

![Choosing between two listeners on Windows](images/profiles.png)

Select **Edit** under your name to preview any of the eight illustrations or **Upload photo** to choose a PNG or JPEG. Selecting an illustration replaces your photo when you select **Save profile**. Choose **Back** to discard the changes. The check mark shows which listener is active.

![Previewing the midnight cat in the profile editor](images/profile-editor.png)

The owner can add a listener, choose a name and avatar, and change **At startup**. Adding a listener turns on **Ask who’s listening**. Choose a name instead to open that profile automatically. Switching saves your place and stops playback and any active Connect session.

Audio, metadata, covers and attached EPUBs come from one shared library. Each listener has separate positions, bookmarks, ratings, shelves, statistics and appearance. The owner manages imports, connections, shared downloads and the library backup tool. An exported library backup contains the owner’s reading data only. It does not include other profiles.

### Profile PINs and access

Edit a profile to pick a personal photo or one of the built-in avatars. Open **Set a profile PIN** to choose 4–8 digits. Select **Lock and switch** before handing the PC to someone else. A protected profile asks for its PIN even when set as the startup profile. Keep the owner PIN safe. The owner can reset a listener’s PIN from Edit.

A PIN is a Pagewave screen lock. It does not encrypt Windows files or prevent someone with access to the same Windows account from modifying those files. Use separate Windows accounts for stronger separation.

To restrict a listener, edit them as the owner and choose **Library access → Only selected books**. Tick the allowed titles and save. New titles remain hidden until you select them. The owner can restore access without resetting the listener’s position.

### Family listening

Set a PIN on the owner profile first. Add or edit a listener, tick **Child profile** and choose their books. Children only see selected local or downloaded titles. You can hide attached EPUBs and set a daily budget in listening minutes. Zero means unlimited. The budget resets at local midnight and still counts playback when statistics are paused. Windows clock changes and file access are outside these controls.

Choose **Set up guest** to lend someone a selection of books. Select **End guest session** or close Pagewave to discard their activity. With family options enabled, adults without their own PIN use the owner PIN. With children present, the owner unlocks Guest. With multiple children, set individual PINs or use the owner PIN to unlock them. Lock the owner profile before handing over the PC.

### Profiles on other devices

[Choose listeners for Pagewave Connect](connect.md#choose-listeners) to share a profile’s progress between Windows, a browser, an Android phone and an Android-based Fire TV. Start sharing as the owner. Check which listeners are included in each code. Switching listeners on Windows stops live sharing.

### Home

Use **Home → Resume** to continue at your saved position. The default order shows your series and personal picks next. Pagewave ranks unread books on this PC by familiar authors, genres, narrators and favourites. It keeps later volumes out of recommendations until you reach them. Use the sliders beside the greeting to reorder or hide rows, set a daily goal in minutes, choose a backdrop and pick a startup page. Coming soon uses saved release dates. Open **Discover → Release calendar** to refresh your follows.

![Windows Home with the current audiobook and grouped sidebar](images/dashboard.png)

Select **Book details** for chapters, related books, bookmarks, tracked listening time and the synopsis when supplied by Audiobookshelf. In **My series**, the percentage covers the books in your library. The highlighted next volume follows the same order as **Continue series**.

### Discover and Activity

- **Discover** brings together suggestions, author follows and upcoming releases. Owners can use **Find a book**, **Missing books** and **EPUBs** with a [configured Wizarrd connection](wizarrd.md). Searching and approving recordings remain separate actions.
- The **bell** opens Activity centre. Resume a background search or open **Downloads & imports** for transfer controls and manual review. **Clear completed** clears session notices. Active work continues. EPUB matches appear after checking the EPUB report.
- **Downloads** on the sidebar manages offline copies on this PC. **Settings → Connections → Server dashboard** checks connected services. Prowlarr and VPN status require a paired server that reports search health.

### Appearance and player

In **Settings → Personalisation → Appearance**, try **Adaptive** to tint the app from cached artwork. Missing, monochrome and unsupported artwork uses a dark palette with warm highlights. You can also choose Midnight Luxe, Obsidian, Emerald Library, Royal Archive, Cosmic, Parchment or Nordic. Existing layouts are preserved. For the grouped shortcuts, start with the Balanced layout and use **Customise sidebar → Restore defaults**. Select a section heading to fold it.

The bottom player shows a waveform for supported local or downloaded audio and a seek bar for streaming. In whole-book mode the markers show chapter boundaries. Expand the player and enable **CC** for linked EPUBs. **More lines** adds earlier words without revealing upcoming text. Use **Ctrl+Shift+M** for the floating mini-player.

### Find your way around

Select the spines icon in the view switcher to browse your current results as bound volumes. Choose the shelf or list icon to switch back.

Open **My Library** and choose **All books**, **In progress**, **Series**, **Finished** or **DNF**. Select the split-panel icon beside Pagewave to collapse or expand the sidebar. Your saved sidebar order and visibility carry over when updating.

![Library tabs and compact toolbar](images/library-tabs.png)

Select **Filters** to combine author, narrator, series, rating, length, source, EPUB and favourite filters. Remove a filter with its ×, or select **Clear all**. Changing shelves clears the filters. Books from a disconnected service may only have a download or streaming status until you reconnect.

Choose **Create a shelf** to make your first shelf. After that, use **+** beside **My shelves**. Click **My shelves** or **History** to fold or unfold the list. Pagewave remembers your choices. If a shelf name is shortened, hover over it to read the full name.

The bottom row stays visible when you scroll. In the Balanced layout, next to **Settings**, the shuffle arrows open **Mystery pick** and the circular arrows **Scan for books**.

### Find anything

Press **Ctrl+K** from the library, player or EPUB reader, or select the keyboard icon beside **Add books**. Type a book title, narrator, bookmark phrase, setting or action. Use **↑** and **↓** to choose a result and **Enter** to open it. **Esc** cancels. Hidden sidebar destinations are included. Close any open tool or leave the mini player first.

![Search results for a title with matching books and notes](images/palette.png)

Press **Ctrl+,** to open the floating Settings panel. Press **Esc** or click outside it to return to the same screen. Choose a category on the left, or search across all categories for a term such as *smart resume*, *Jellyfin* or *dark mode*. Press **Enter** to open the first match. Use the back arrow to return to Settings.

![Settings showing listening preferences and category navigation](images/settings-new.png)

### Navigation presets

Open **Settings → Personalisation → Navigation**, or press **Ctrl+K** and search for *Navigation*. Pick a layout and choose **Apply layout**.

| Layout | Sidebar and player |
| --- | --- |
| Simple | Home, My Library and your shelves. Essential playback controls. |
| Balanced | Adds the Reading desk, Statistics, Play queue, Favourites and a bookmark button. The default for new libraries. |
| Power user | Direct links to library categories and the full bottom player. |
| Original layout | Available when upgrading with a saved sidebar. Returns to the layout you had before switching. |

![Pagewave navigation presets](images/presets.png)

Each preset remembers its own sidebar arrangement, hidden items and player shortcuts on this PC. Your books, queue and progress stay the same. The split-panel button next to Pagewave switches to icons. Use the same button to bring the labels and shelves back.

Press **Ctrl+K**, search for an action such as *Downloads*, then choose **Pin to sidebar**. Highlight a different result with the arrow keys or right-click it first. Choose **Unpin from sidebar** to remove a shortcut. Player actions that need a book appear when that action is available.

![Home with Downloads pinned to the sidebar](images/navigation.png)

### Customise the sidebar

Drag a shortcut directly in the sidebar and release it at the highlighted line. Pagewave saves the new order immediately. You can move **History** or **My shelves** as a group, or drag individual items within each group. Drag the bottom shortcuts left or right.

For more control, right-click the sidebar or open **Settings → Sidebar**. Choose **Menu**, **History**, **My shelves** or **Bottom bar**. Drag a row or use its up and down arrows. Untick anything you want to hide. Hiding a shelf keeps its books and rules. Settings stays visible so you can bring items back.

The sidebar previews your changes. Choose **Save** to keep them or **Cancel** to discard them. To start again, select **Restore defaults → Save**. Library backups include the order and visibility of your shortcuts and shelves.

![Customise sidebar with drag handles, move arrows and visibility controls](images/sidebar.png)

### Find a cover

To use your own picture, open **Book details → Find cover → Choose from PC**. If you’ve already chosen artwork, the button says **Change cover**. Select a JPEG or PNG up to 25 MB, check the preview and press **Use cover**. No internet connection is needed.

Pagewave stores a JPEG copy up to 1,200 pixels on the longest side. You can move the original picture afterwards. **Change cover → Restore original cover** returns to the imported artwork or Pagewave’s generated jacket.

To look up an edition online, follow these steps.

1. Click a book to open **Book details → Find cover**, or choose **⋯ → Find cover**.
2. Check the title and author. You can remove a series number or leave the author blank without changing your library.
3. Press **Search**. Select a jacket to preview your choice, then press **Use cover**. **Cancel** leaves the artwork unchanged.

Pagewave searches [Open Library](https://openlibrary.org/dev/docs/api/search) only when you press **Search**. It sends the title and optional author you entered. It requests artwork by ID from the [Open Library Covers API](https://openlibrary.org/dev/docs/api/covers). Your audio, EPUBs, folder paths and listening history stay out of the request. Importing and scanning folders never trigger a cover search.

The catalogue includes print editions, so the design may differ from the audiobook. If no covers appear, try a shorter title. Pagewave saves your choice in the local `Covers` folder and leaves the original files alone. To undo it, open **Change cover → Restore original cover**.

### Scan for new books

Pagewave checks saved folders and their subfolders for new audiobooks each time you open the app. This is on by default. To change it, open **Settings → Library folders** and tick or untick **Scan for new books when Pagewave opens**. The change is saved immediately and applies the next time you open Pagewave.

If no folders are saved, Pagewave opens without prompting. Select **Scan for books** (the circular arrows beside Settings) to choose your first folder. **Add books → Add folder** also remembers the folder you choose. Selecting individual files does not register their parent folders.

Startup scans run in the background and keep you on your current shelf. They skip known file paths and leave missing books, listening positions and edits alone. A moved or renamed file can be imported as a new book.

**Scan for books** works at any time, even with startup scans off. If you remove a local book from the library in v1.7.1 or later, automatic scans skip those files. A manual scan can add them back if they are still in a saved folder.

Use **Settings → Library folders** to review the locations, add another folder, scan them all or **Forget** a folder. Forgetting a folder does not remove any files or library entries.

### Tidy up your library

- **In progress → ⋯ → Remove from In progress** pauses the selected book if it is playing. It stays in **All books** with its position, bookmarks, ratings and shelves intact. Play it again to put it back in progress. To remove a book from the library, use its menu in **All books**.
- **All books** starts in **Series order**. Each series appears alphabetically alongside standalone titles. Numbered volumes come first, followed by unnumbered entries. Pick a different sort whenever you like. Pagewave saves your choice for **All books** separately from the other shelves.
- **Edit book → Narrated by** lets you add or correct a narrator. Separate multiple names with commas. You can search by name, select **All narrators** to filter by an individual voice, or sort by **Narrator**. Use **No narrator listed** to find gaps. For new imports, Pagewave reads supported narrator tags and narrator credits supplied by Audiobookshelf.

### When a book has multiple files

Pagewave reads unencrypted audio including MP3 and M4B. Codec support depends on the WebView2 runtime. Matching album tags or numbered filenames in one folder help group parts. M4B files stay separate by default.

For exceptions, choose **Add books → Combine files as one book** or **One book per file**. Pagewave skips already imported paths. Regrouping an existing book requires removing the library entry and importing again. **This resets its saved progress**, so note your position first.

## Customise Pagewave

Click the **Settings** cog at the bottom left or press **Ctrl+,** in the library. The **True black** switch changes the library and player to a pure black background. Switch it off to restore your previous scheme. Pagewave remembers your choice between sessions.

Select **Appearance** to fine-tune the look. **Save** keeps your choices on this PC. **Cancel** or **Esc** restores the last saved look. To return to the original settings, choose **Reset → Save**.

![The Appearance panel showing the Orchid colour scheme, accent controls and shelf options](images/appearance.png)

- **Colour scheme** changes the library, playback controls, mini player and menus. The light choices are Evergreen, Coast, Blush and Honey. For a darker library, try Midnight, Orchid, Ember, Graphite or True black.
- **Accent colour** changes buttons, links and progress bars. Choose **Auto** for the scheme’s own accent, select a swatch or use the multicoloured **+** to pick your own. Pagewave may lighten or darken it to keep text readable.
- **Headings** switches between Classic and Modern. Your EPUB text keeps its reading font and size.
- **Shelf view** adjusts the size of book covers in the library grid. The number of books per row depends on the window width. Clear **Show wooden shelves** to display covers on a plain background.

Choose **Settings → EPUB reader → Match app** to follow the library colours. To keep pages black even when the library is light, choose **True black** in the reader settings. Changing the library scheme leaves your chosen paper alone.

## Read along with an EPUB

Open the audiobook’s details and choose **Attach EPUB**. Select a local, unencrypted EPUB with readable XHTML text. **Read & listen** opens it again later. The reader shows text and headings and omits images and publisher layouts. Reading and listening positions are saved separately.

**Pages** fits the text to the window. Turn pages with Previous and Next, the mouse wheel, the arrow keys or Page Up and Page Down. Page numbers are per section and adapt to text size and window dimensions. **Scroll** displays a continuous section.

Open **Reading appearance** while reading or **Settings → EPUB reader** from the library to choose Paper, Sepia, Dark, Midnight, Blush, True black or **Match app**. The same panel controls side margins and optional page animations. Animations respect the system preference for reduced motion.

### Follow the narrator

**Follow audio** highlights the current paragraph and word and turns the page automatically. Turn a page or scroll manually to read independently. Choose **Follow audio** to catch up. To keep just the paragraph highlight, open **⋯ → Read-along timing** and clear **Highlight individual words**.

Click a paragraph as the narrator begins it and choose **Sync here**. For a precise correction, pause the audio, select the word you hear and press **Ctrl+Shift+S**. Pagewave remembers the timing for this EPUB. Repeat later in the book to correct drift. The points must follow the same order in the text and audio. Click a paragraph and choose **Listen from here** to move the audio to that passage.

If you have an SRT or WebVTT transcript timed from the start of the whole audiobook, choose **⋯ → Read-along timing → Choose timing file**. Review the match count and time range before replacing existing points. Pagewave looks for distinct phrases in the EPUB and skips ambiguous or mismatched lines. At least two matching cues are required. Use **Reset to estimates** to clear the points. Matching runs locally without a speech download or online transcription service.

Pagewave uses the exact times of saved points and matched cue starts. It estimates word timing between them, so pauses or skipped passages can introduce drift. Word-level captions give the best results. Imports support files up to 16 MB and 50,000 timing points. A multi-word cue can use two points. For longer books, use sentence-level captions or a shorter transcript with the original timestamps.

When chapter and EPUB section counts match, Pagewave pairs them in order. Otherwise it estimates timing across the whole book using word counts and elapsed audio. An introduction or a different edition can throw off the estimate. Play a known chapter, open the corresponding EPUB section, then choose **⋯ → Match this section to current chapter**. Abridged editions can still drift.

### Live captions

Attach the matching EPUB, expand the Windows player and select **CC**. Pagewave remembers this choice for books with an EPUB. Select **CC** again to turn captions off. Captions also work in full screen with **F11**.

![Expanded player with the narrated word highlighted and shortcuts to Characters and What did I miss](images/captions.png)

**Characters** shows recent mentions of a suggested name or one you type. **What did I miss?** shows up to six excerpts from the previous two minutes. Select one to seek back and press **Ctrl+Z** to undo. Both views stop at the word shown when you opened them, even if playback continues.

Pagewave uses the EPUB text and your reading sync points. Timing is approximate, especially if the editions differ. If captions run ahead, use **Sync here** in the reader to correct the alignment. Looking up a character leaves your saved reading page alone.

### Previously in this book

In the reader, choose **⋯ → Previously in this book**. **Quick recap** shows up to three short extracts. **My highlights** shows up to six and prioritises bookmarked paragraphs and characters saved in the Codex. **Recent only** follows the latest passages in order.

Pagewave selects quotations from the preceding text on this PC. The cutoff is the reader position when you open the recap. If the audio and text have drifted, correct the position first. Opening a recap leaves playback and your page in place.

### Name finder

Highlight a name in the EPUB, then choose **Find earlier mentions** or press **Ctrl+Shift+F**. For a full name, drag across the words within one paragraph. If you get no matches, try just the first name or surname.

The results start with the most recent passage. Choose **More context** to expand a long paragraph in place, or **Show older passages** to keep looking back. Even in the same paragraph, the text stops **before the start of your selection**. The cutoff comes from the text you highlighted, independent of your audio position.

This search runs on your PC and covers only the open EPUB. It ignores capitalisation and matches whole names, so searching for Ann skips Annette. Close the panel with **Esc** to return. Listening continues if the audio was playing.

![Name finder showing two earlier passages about Elin](images/name-finder.png)

### Character Codex

Select a name, choose **Find earlier mentions → Character Codex** and save a personal note. Open **⋯ → Character Codex** in the reader to browse saved profiles and suggested names. Suggestions come from repeated capitalised words before your reading position, so places may appear too. The directory uses the start of the page when reading manually. A selection gives a more precise cutoff.

Profiles show earlier mentions and first and last section numbers. Notes are tied to your place in this EPUB and included in library backups. Going back before a note hides it. **Series memory** lets you choose a finished, lower-numbered volume in the same series with an attached EPUB. It uses your library’s series, volume and finished status. Check those details before opening an earlier volume.

In **Character Codex → Relationship map**, pick a person, connect another name and give the connection a label. Select a related name to explore their connections. Going back before the passage where you recorded a link hides that link.

### Find a passage

![Searching for “brass” in two passages of the same EPUB chapter](images/find.png)

Press **Ctrl+F** in the reader and enter a name or phrase. This searches the entire EPUB, including pages ahead. Select a passage to highlight it without moving the audio. Choose **Listen** next to a result to play from its estimated timestamp. Choose **Follow audio** when you want automatic page turns again.

### Save a bookmark

Press **Ctrl+B** or select the bookmark button to save the audio time. Select text first to save those words. During manual reading Pagewave uses your visible passage. When following audio or listening with the reader closed, Pagewave estimates the passage from playback time.

Open **Bookmarks** in book details or **View bookmarks** in the reader menu to add notes, remove bookmarks or return to both positions with playback paused. If you replace or detach the EPUB, the original excerpt and audio time remain available.

## Reading desk

Open **Reading desk** (under **History** in the classic layout) or press **Ctrl+Shift+B** in the library or reader. If you have hidden History, the keyboard shortcut still works. You can also open **Bookmarks → Search all bookmarks** from a book.

### Search all bookmarks

Search by title, author, series, narrator, chapter, passage or note. Try a character’s name and an author’s surname together. Narrow the list to one book, bookmarks with notes, EPUB passages or audio bookmarks without a passage. New bookmarks appear first. Older ones without a creation date follow in title and audio order.

Select a result to return to that spot with playback paused. The pencil edits your note. The card button appears when a bookmark contains a passage or note.

![Reading desk with searchable bookmarks across the library](images/reading-desk.png)

### Plan a finish

Click an unfinished book’s cover and choose **Plan**, or use **Reading desk → Listening plans**. Choose a date, review the suggested pace and select **Save plan**. The 7, 14 and 30 day options include today.

![A seven-day listening plan at double speed](images/planner.png)

The target splits the remaining recording across the days left. For example, with six recorded hours left, three days and 2× playback, you need one listening hour today. **Listen to** gives the position on the full audiobook timeline. Skipping ahead or rewinding changes the amount left today. The plan recalculates from your position on the next day. It works with statistics paused.

Open **My plan** on the book to change or remove the deadline. An overdue plan shows the remaining time until you choose another date. Finishing the book clears the plan. Library backups include saved plans.

### Make a quote card

Select a passage in the EPUB and press **Ctrl+B**. Find the bookmark in **Reading desk** or the book’s **Bookmarks** and choose **Create quote card**. Pick **Tide**, **Midnight** or **Rose** and decide whether to include the chapter and timestamp. When both an excerpt and a note exist, the passage is selected first. Choose **My note** to use your own words instead.

Choose **Save PNG** and pick a location on your PC. The 1440 × 1800 image contains the text and attribution shown in the preview. Pagewave does not upload it.

![Quote card preview with the Midnight palette selected](images/quote-card.png)

## Reading passport

**Statistics → Passport** shows all tracked years together, with one stamp per finished book per year. Select a stamp to see book details. Only books still in the library count towards finish and author awards.

Unlock a golden cup for your first finish, a crescent moon for ten listening hours, a lighthouse for a seven-day streak and a compass for finishing books by five distinct authors. Resetting statistics clears progress and stamps.

## TBR and Favourites

Use the **book with a plus** to add a title to your TBR (to be read) list. A tick replaces the plus when the title is saved. Use the **heart** for Favourites. A book can be on both lists. Select either icon again to remove it from that list. Your listening position, bookmarks and star rating stay as they are.

You can save books from the library, the expanded player or **Find a book**. Saving a search result keeps the title and author for later. It doesn’t request a copy or start a download. Pagewave links it to a playable copy when your library has a single matching title and author. If there are several recordings, you can choose the one you want in the library.

- In Companion, open **Library → Audiobooks** and select **TBR** or **Favourites**. Select **All** to return to the full shelf. Search and filters work inside each list. Choose a title marked **Not in library** to find it again when search is available.
- On Windows, choose **TBR** or **Favourites** in the sidebar or library tabs. Local books stay with your Windows listener profile. If Companion is unreachable, Windows keeps changes to connected library books on this PC and retries when the same account reconnects.
- On Android and Fire TV, open **Library → My lists**.

Lists are private to the signed-in account. Use the same Pagewave account and an enabled Companion connection to see your saved books across devices. Removing a title from a list leaves the library copy in place.

## Smart shelves and discovery

Choose **Create a shelf** or **+** beside **My shelves**, name the shelf and tick **Smart shelf**. Combine reading status, minimum stars, maximum hours, title or creator text, favourites and EPUB availability. Every rule must match. Use **Edit rules** to change them. Smart shelves update from your library and travel with backups.

**Mystery pick** draws from your current custom shelf or the whole library. It starts with unfinished books excluding DNF. Pick again to try another match or open the result for details.

**Series** shows gaps among positive whole volume numbers from 1 to the highest number you own. Fractional novellas are skipped. Pagewave cannot infer missing sequels beyond the last known volume.

## Listening tools

### When a book counts as started

You can try a new audiobook or replay a finished one for **30 seconds of listening** before Pagewave saves progress. A quick preview leaves your Continue Listening shelf, finish date and listening statistics alone. Autoplay still works.

The timer follows real listening time at any speed. Pauses, buffering and skipped audio do not count. You can pause, resume or change chapters in the same player. Closing the book or switching books before 30 seconds discards the preview. Once you reach 30 seconds, Pagewave saves your current position and includes the first 30 seconds in enabled listening statistics.

If the book is already in progress, even a short listen saves your place as usual. You can still add bookmarks or mark a book finished yourself.

### Narrator Studio

Open the equaliser in the expanded player or choose **Settings → Narrator Studio**. Select **Warm**, **Clarity**, **Soft** or **Flat**, or adjust the five frequency bands. Voice enhancement brings out consonants. Volume normalisation automatically adjusts the level during playback, with compression for louder passages. It leaves the original file and background soundscapes alone.

![Five-band equaliser with voice enhancement and volume normalisation](images/studio.png)

To make a separate profile, tick **Remember for this narrator** before adjusting the sound. Pagewave uses the full narrator credit, including co-narrators. Untick the option to remove that profile and return to your defaults. Add a missing credit in **Edit book → Narrated by**. Switch off **Enable** to compare with the original sound. The first switch to processed audio may briefly reload the track.

### Plan a session

Open the moon button and choose **Plan a session**. Enter the minutes you have. Pagewave looks for a chapter boundary you can reach at your current speed and uses a timed stop if none fits. Changing speed later changes when you reach the chosen spot.

After using the timer, choose **Find my place** to return to the timer’s starting point, a chapter or a shorter rewind. Use **Undo seek** to reverse the jump.

### Player tools

Select **⋯** at the right of the bottom player or in the expanded view. **Audio** includes the equaliser, background sounds, sleep timer and queue. **Reading** changes with the book and the reader. **Immersion** opens environments, full screen, the mini player and Connect.

![Player tools with bookmark and sleep timer pinned](images/player-tools.png)

Pin up to two shortcuts to the bottom player. A shortcut appears when it applies to your book. **Reset shortcuts** restores the bookmark button. Select **Show all bottom controls** if you prefer the previous layout. Chapter navigation is always available in the expanded player and with **Shift+Left** and **Shift+Right**.

### Expanded player

Press **F11** while listening or choose the full-screen icon in the expanded player. Pagewave fills your current display with the last environment you chose, starting with colours from the book cover. Press **Esc** to return to the expanded player, then **Esc** again for the shelf.

Click the **up arrow** beside the current book in the bottom bar, even when playback is paused. The player opens in the centre of the window. Click the cover to open book details. The screen icon opens **Pagewave Connect** so you can send the current book to a paired device.

Click the **down arrow**, click outside the player or press **Esc** to return to your shelf. Playback continues from the same point. Opening the EPUB also collapses the player. The up arrow returns when you leave the reader, even if the EPUB is still attached.

![The expanded player showing a whole-book timeline below the cover and the current chapter below the title](images/expanded.png)

For a book with chapters, the timeline under the cover shows the other time scale. Choose **Book** or the chapter number beside the main timeline to swap them. The whole-book bar shows chapter breaks and bookmark flags. Hover over either bar to preview a position and its chapter. Clicking or dragging changes your place and preserves the paused or playing state.

Choose the cog in the expanded player or open **Settings → Playback**. Set rewind and forward independently from 5 to 90 seconds. Turn off the cover tint, second timeline or individual shortcuts for Connect, soundscapes and the mini player. An active soundscape stays accessible until you switch it off. **Restore player defaults** resets just these player options.

### Listening environments and focus mode

In the expanded Windows player, select the **mountains** icon. Click a background to preview it. Choose **Full screen** to keep the playback controls visible, or **Focus mode** for a quieter view.

![Listening environments preview and dimmer in the Windows player](images/worlds.png)

The original **Cover colours**, **Northern lights**, **Rainy skyline** and **Ember woods** sit alongside seven new landscapes.

| Scene | View |
| --- | --- |
| Tempest spires | Lightning over a sea of violet crystals |
| The elder valley | A sunlit castle, arched bridge and distant peaks |
| Winter pack | Wolves beneath a copper moon in a snowstorm |
| Neon harbour | Rain, holographic signs and city lights reflected in water |
| Skyport Nine | Ships passing an orbital station beyond an observation window |
| The outer rings | A ringed planet and shooting stars |
| Amber crossing | Travellers crossing dunes under twin suns |

![Wolves on a snowy ridge in focus mode](images/scene-pack.png)

Try **Golden hour**, **Dusk**, **Vivid** or **Silver screen** under **Colour**, or keep the original palette. Adjust **Dim background** for contrast. **Motion speed** changes how quickly the scenery moves, independently of narration speed.

Check **Only for this book** before entering full screen or focus mode to save a book-specific setting. Otherwise your selection becomes your profile default. To remove a book’s override, click **Use defaults**, then choose **Full screen** or **Focus mode**. Close the preview without entering either mode to discard changes.

In focus mode, controls fade after a few seconds of playback. The title, chapter, progress and any [live captions](#live-captions) stay visible. Move the pointer, press Tab or pause to bring the controls back. Press **Esc** to leave focus while staying in full screen.

![Northern lights over a lake with chapter and elapsed time in focus mode](images/aurora.png)

Pagewave remembers your background, dimmer and motion preferences. Animation pauses with playback and respects the reduced motion setting in Windows. For a still background, clear **Animate during playback**. The scenes are drawn on your PC and leave audio alone. Use **Soundscapes** separately to add rain, waves or a crackling fire.

### Waveform and fine seeking

In the expanded and full-screen Windows players, the main timeline shows the sound level in a local or downloaded book. Taller bars represent louder audio. The accent colour shows what you’ve already heard. Drag or click anywhere to seek. **Shift+click** either timeline to start the chapter at that point.

Select the **magnifier** beside the chapter name to zoom in around your place. You’ll see up to a minute of the book, with the start and end times on either side and your position in tenths of a second in the middle. Drag the slider or use the left and right arrow keys while it has focus. Press **Esc** or click the magnifier again to return to the usual timeline. **Ctrl+Z** undoes a mistaken jump.

![Fine seek view with quiet passages and the current book time shown below the waveform](images/fine-seek.png)

Pagewave measures sound levels locally in ten-minute sections, starting near your position. You can keep listening while it works. Unprocessed sections show a line. Streams, network shares and files that can’t be analysed keep the standard slider. Fine seeking still works. Choose **Settings → Playback → Audio waveform** to switch off analysis and use the standard slider for all books.

### Find a chapter or bookmark

Press **Ctrl+J** or click the chapter title in the expanded player. Type the chapter number or part of its name. Switch to **Bookmarks** to search notes, passages and chapter names in this book. Choose a row to jump there. **Ctrl+Z** takes you back.

To jump to a specific time, enter minutes and seconds (`32:10`) or hours, minutes and seconds (`1:23:45`). You can include tenths of a second (`32:10.5`). Select **Go to**. Times are measured from the start of the whole book at the original recording speed.

![Searching the current book by chapter, start time and length](images/player-chapters.png)

### Chapter or whole-book time

On a book with multiple chapters, choose **Book** beside the playback bar to switch to chapter time. **Ch. 2/8** means you’re in chapter 2 of 8. The left timer shows elapsed time in this chapter, and the right timer counts down to its end. Drag the slider to seek within the chapter. The timers reset as playback moves into the next chapter.

**Ends 21:46** gives the estimated local finish time if you keep listening at your current speed. Hover over the estimate to see the listening time left. For example, if the recording has **−24:00** left at **1.5×**, you have **16 minutes** of listening left. Starting at 21:30, you’ll finish around 21:46.

Pause to see the remaining listening time in place of the finish time. Seeking or changing speed updates the estimate immediately. The estimate appears in the bottom bar, expanded player, EPUB reader and mini player when chapter time is selected.

Select the chapter number to return to the full book. Pagewave remembers your choice in the library, EPUB reader and mini player, including after a restart. A recording with no chapter divisions uses whole-book time. A multi-file book can use each file as a chapter.

Click the book cover or the title in the bottom bar to see each chapter’s **Start** time and **Length**. Choose a row to play from that point. Changing the timeline leaves your saved position and bookmarks in place.

![Chapter start times and lengths in book details](images/chapters.png)

### Playback controls

- **Playback speed** opens from the **1×** button beside the bookmark in the library, EPUB reader or mini player. Drag the slider from **0.5× to 2×**, press **−** or **+** for 0.05× steps, or choose a preset. **1×** restores normal speed. The panel estimates the listening time left at your chosen speed. The chapter and bookmark times stay in the original recording's timeline.

  Each book remembers its own speed across switches and restarts. For faster narration, tick **Allow up to 3×**. Queue estimates use each book’s saved speed.

- **Undo seek** returns to the position before the last chapter jump, skip or progress bar change. Click the button that appears briefly, or press **Ctrl+Z** while the same book is loaded.
- **Headset buttons** use the Windows media session. On compatible devices, play and pause work in the background. Previous and next move between chapters, while seek controls use your rewind and forward intervals. Other media apps may take over the active session.

- **Play queue** lets you add, reorder, remove and start books. In **Series**, choose **Queue series** to add unfinished volumes in reading order, skipping the current book, finished titles, duplicates and DNF books. Turn off **Play next automatically** to stop between books. The queue and preference survive a restart.
- **Mini player** stays above other apps. Click the small window beside Next chapter or press **Ctrl+Shift+M**. Drag the title bar to move it. Click the cover, click Restore or press **Esc** to return.
- **Soundscapes** opens from the waves button. Mix Window rain, Night tide or Hearth beneath your book with the background volume slider. Pagewave generates all three sounds locally. They pause with the book.
- **Sleep timer** opens from the moon button. Stop after a set time or at the end of the current chapter. You can fade out the last ten seconds and bookmark the point where you started the timer. Find **Sleep timer started** in Bookmarks the next morning. A timer stops the queue from continuing into another book. Switching books cancels the timer. Seeking outside a timed chapter cancels the chapter stop.

![Window rain, Night tide and Hearth with a background volume slider](images/sounds.png)

## Missing books

[Find a book or series](wizarrd.md#find-a-book-or-series) · [Illustrated walkthrough](wizarrd.md) · [Print the quick guide](Pagewave-Missing-Books-Guide.pdf) · [Check your server](automatic-downloads-plan.md#server-dashboard)

In the Windows owner profile, go to **My Library → Series → Missing books**. Sync Audiobookshelf first. This view supports a direct private IPv4 address with Audiobookshelf on port 13378 and Wizarrd on port 8790 on the same machine.

1. Enable sign-in in Wizarrd. Create a dedicated non-admin API key with access to your series.
2. Choose **Connect Wizarrd** and enter the key. Pagewave protects it with your Windows account. Only use this on a trusted home network because HTTP sends the key unencrypted.
3. Choose **Missing**, **Upcoming** or **Activity**. Search by title, author or series. **Refresh** reads Wizarrd’s latest catalogue. Use **Open Wizarrd** for server administration.

### Search for a recording

Owners with the [optional Wizarrd approval service](../pi/wizarrd/README.md) can choose **Pair downloads** once and enter the server pairing key. The key stays protected by your Windows account. If you already see **Search** next to missing books, this PC is paired.

1. Choose **Search** beside a missing volume. This sends a query to the configured torrent sources. You can close the window and reopen the search. Results expire after ten minutes.
2. Check the title, edition, source, size and match confidence. Wizarrd can misidentify recordings. Only single recordings with known sizes up to 4 GiB are shown.
3. Select **Review**. Choose **Back to results** to compare, close to cancel, or **Approve download** to queue that one recording on your server. Only approve material you are authorised to download and share. Torrents can upload while downloading.
4. Check **Activity** and use **Refresh** for the latest status. If a confirmation is interrupted, check the queue before trying again.

### Live download progress

In the Windows owner profile, open **My Library → Series → Missing books → Activity**. With the [7.9 server module](../pi/wizarrd/README.md) and a paired PC, Pagewave checks active downloads about every four seconds. It checks less often when idle. The Pi only queries qBittorrent for pending transfers.

The progress bar shows the percentage and, when available, the downloaded size, total size, speed and estimated time left at that speed. Paused and stalled downloads show their current state. If the connection drops, the last reading is labelled and Pagewave retries. A download can reach 100% before Wizarrd has finished verifying the audio.

**Import alerts** is on by default in Activity. Pagewave shows a one-time alert when a verified recording is eligible for manual review. Choose **View activity** to open the queue. Turn off **Import alerts** to mute these notifications without stopping progress updates. Muted alerts are not replayed when you turn them back on.

Keep Pagewave running with the owner profile active. When the app is in the background, it also requests a Windows notification without the book title. Windows notification settings and Do Not Disturb can silence it. A closed app cannot show alerts. Eligible items still waiting on the Pi are checked when you next open your profile. Automatic imports continue to use your server rules.

### Control a download

In the Windows owner profile, open **My Library → Series → Missing books → Activity**. A paired [7.10 server](../pi/wizarrd/README.md#upgrade-from-79) shows controls beside each eligible live Pagewave transfer.

- **Pause** keeps your place in the download. You can close Pagewave. The server skips its stalled transfer timeout while paused.
- **Resume** starts the same transfer and restarts the timeout. It may have to wait for peers or a free queue slot.
- **Cancel** asks for confirmation. Choose **Keep transfer** to go back. Confirming stops the transfer. Pagewave checks for unused partial files after two minutes and logs the outcome in **Admin → Activity → Download cleanup**. Imported books stay in your library.
- Cancelled books return to **Missing** for manual search. The server skips automatic retries for that book while the cancellation record exists. A new search may start a fresh download.

Controls disappear when live data is unavailable, a book finishes or the server cannot verify a single matching transfer. Check Activity again if an action could not be confirmed.

### Review an import

With the Windows owner profile and the [v7.8 server integration](../pi/wizarrd/README.md), go to **My Library → Series → Missing books → Activity**. Existing paired PCs keep their pairing after the server upgrade.

1. Choose **Refresh**. When verification finishes, choose **Review import** beside the recording.
2. Compare the release, narrator, file count, size and destination. The folder shown is relative to your server’s library root. Expand the verification checks to see details. Warnings require acknowledgement.
3. Choose **Later** to leave the recording untouched or **Approve import** to add it to a new folder. The server checks the files and destination again. Reviews expire after ten minutes.
4. On Windows, the review closes and [the import runs in the background](wizarrd.md#background-imports-on-windows). Keep listening with **Import alerts** enabled to see a notice when it finishes or needs attention.
5. **Imported · Awaiting sync** means the files are in place. Give Audiobookshelf time to scan, then sync your library. If you closed Pagewave, refresh Activity before trying again.

This workflow supports single torrent recordings for monitored series. It cannot force failed checks, overwrite an existing book, merge into a folder, import a bundle or delete a recording. Automatic imports keep their existing policy. If a check blocks the import, resolve the issue on the server before trying again.

Pagewave shows monitored editions with at least one matching Audiobookshelf item in your library. A missing book is a catalogue gap. It may have no available recording. An unconfirmed release shows **Date to be confirmed**. These entries stay out of your listening library and statistics.

Without pairing, the view only reads series. Installing Pagewave does not set up sources, change automation or start downloads. **Disconnect** removes both saved keys from this PC. Revoke it in Wizarrd to invalidate the key itself. Existing local series and gap indicators still work without Wizarrd.

## Ratings, series and statistics

### Bookmarks across devices

Update Pi Companion and the apps to v9.7.0 or later. Use the same authorised Audiobookshelf account and the same audio edition. In Windows **Settings → Connections**, enable **Sync bookmarks, notes and DNF via Pi Companion** and select **Sync now**. Only the Windows owner shares these items. Other Windows profiles and Jellyfin remain separate.

- **Windows** — Press **Ctrl+B** to save a bookmark. Open **Reading desk** to find and edit notes. Use the DNF button in book details.
- **iPhone** — Tap the bookmark with a plus sign beside the chapter in the player. Add an optional note and save. Open **Bookmarks** and tap a saved time to jump back.
- **Android** — Open **Notes** in the player.
- **Fire TV** — Select **Book tools**, then save a bookmark or open a saved time to jump, edit or delete.

The Pi merges bookmarks by ID. For competing edits the last change accepted by the Pi wins. Deleting a bookmark removes it and its note across devices. DNF pauses the book and keeps your place. Undo DNF or resume playback to clear it. Allow a short time for other open apps to refresh. Changes made during an outage retry when the app is running and connected again.

Notes and audio timestamps are stored on the Pi. The native clients send the account session token over local HTTP. Use this only on a trusted home network. This feature leaves EPUB excerpts, sections and word offsets on the original device. Text you type or paste into a note is shared.

### Ratings across devices

To add your score to a shared book’s average, see [Friends ratings](friends.md#friends-ratings). Syncing your personal scores alone keeps them private.

Use the same Audiobookshelf account with the authorised Pi Companion v9.6 or later. In Windows **Settings → Connections**, check **Sync ratings via Pi Companion**. A Windows owner with shared statistics connected starts with ratings sync enabled. Uncheck it to stop syncing on this PC. This feature shares the session token with Companion over local HTTP, so use only a trusted network.

Scores follow the Audiobookshelf book ID. Your first sync keeps existing ratings. If a different score already exists, open **Review ratings** in Connections or the book details to choose **This PC** or **Pi**. Clearing a rating syncs too. Leave the apps open for a refresh or choose **Sync now**. Guest and additional Windows profiles and books outside Audiobookshelf stay local.

### Sync finish dates

Sign in to the same Audiobookshelf account on each device. Use Windows library sync in the owner profile, direct Audiobookshelf sign-in on Android and Fire TV, and Pi Companion on iPhone. Finish date sync requires v7.14.0 or later. Other Windows profiles keep their own reading history.

| Device | How to change a completed book |
| --- | --- |
| Windows | Open the book menu, choose **Edit finish date**, select the day and save. You can also use **Edit book → Finished on**. |
| iPhone | Tap the calendar beside a finished book in your Companion Library. Select a day and tap **Save date**. |
| Android | Select the completed book, choose **Edit finish date**, pick a date and confirm. |
| Fire TV | Select the completed book and choose **Edit finish date**. Move up and down between the day, month and year. Press left or right to change the selected field, then choose **Save date**. Back cancels. |

Refresh the library on your other devices. Windows also checks periodically. If dates disagree on the first sync, or both copies changed independently, use **Settings → Connections → Audiobookshelf → Review dates**. You can keep the Windows date, use the server date or decide later. When a phone or TV detects a stale edit, refresh and check the current date before trying again.

Audiobookshelf stores the latest completion. Windows retains its local history with one entry per title per year. A correction cannot replace an existing entry in another year. Listening time, bookmarks and EPUB positions stay separate. Editing a date requires a finished book. Pausing or resetting Windows statistics does not erase the date on Audiobookshelf.

Open a cover and move the pointer across a star to preview quarters. Click to save. For 4.75, click the third quarter of the fifth star. With a star focused, press the left or right arrow to adjust by 0.25. Only exactly six counts as exceptional. Choose **Clear** to remove a rating. Use **All ratings** to filter or **Highest rated** to sort. **DNF** means “did not finish”. It pauses the book and keeps your place and rating. Choose **Undo DNF** in **History → Did not finish**, or play the book again.

**Series** uses available metadata, titles such as “River Road, Book 2” and folders such as “River Road/Book 2 – Winter”. **Up next** skips finished and DNF books. Choose **Edit book** to fix a series, enter a fractional number such as 0.5 for a prequel, or clear its series name.

In **All books**, choose **Group by series** next to the shelf and list buttons. In smaller windows, look for the stack icon. Open a stack for the volumes in reading order. Search and filters narrow each stack to matching books. A single match appears on its own. Switch back to **Shelf view** or **List view** to ungroup. Pagewave remembers your choice.

The book you’re listening to stays on top of the stack when you pause. Finishing a volume brings the next unfinished book to the front, skipping DNF titles. Opening the stack still shows the series in order. This changes the cover without starting playback or editing your queue.

### Reading journey

Open **Statistics** and choose a year. **Annual goals** lets you set a listening target, a books target or both. Your current and best streaks span years.

- Each spine in **Listening by month** represents a month. Taller spines mean more listening time. Pick one to explore the month and filter the books below.
- The calendar shows how long you listened each day. Stronger shading marks 30 minutes and one hour. A dot marks a day you finished a book. Select a day to see its listening time and the books finished that day.
- Under **Books you finished**, sort by latest, earliest or highest rated. Select a cover to open the book or **Show all year** to clear the date filter.

![Example year with monthly listening totals and a daily calendar](images/stats.png)

To test books without counting the sessions, open **Settings → Reading statistics** and turn off **Record listening time and finished books**. Pagewave still remembers your place. Switch it back on when you want to start recording again. Missed sessions stay out of your totals.

**Reset statistics** asks for confirmation before clearing listening time, streaks and recorded finishes across all years. This cannot be undone. You can keep tracking paused afterwards. Annual goals, books, positions, finished status, ratings and bookmarks are preserved.

- A title counts once per calendar year when you reach the end or mark it finished. Finishes from before tracking began in v1.2.0 count towards the lifetime total only.
- Listening time records time spent playing. An hour at double speed counts as one hour. Skips and pauses add no time.
- Streaks use local calendar days with at least one second of listening. You have until the end of today to continue yesterday’s streak.

## Connections

Open **Settings → Connections** and choose **Connect** next to a provider. For servers, use an HTTPS address including any base path, for example `https://example.org/books`. HTTP sends credentials without encryption.

### Audiobookshelf

Enter your server, username and password. Alternatively, leave the username blank and enter an existing API token. Pagewave supports [Audiobookshelf’s JWT login and refresh flow](https://github.com/advplyr/audiobookshelf/discussions/4460).

**Sync book details from Audiobookshelf (Windows v7.5.1)**

The library owner can turn on **Settings → Connections → Use Audiobookshelf metadata** after linking the library. **Back up and sync** saves a local snapshot in the Pagewave data folder, then replaces linked books’ titles, authors, narrators, first genre, first series, numeric volume and available covers. Blank server fields clear local values. A missing server cover leaves the last usable image in place. Bookmarks, notes, shelves, ratings and offline copies stay on the PC. Listening positions still follow the usual two-way sync rules.

Edit these fields in Audiobookshelf while this option is on. **Sync now** fetches the full details again, including items whose server timestamps stayed the same. Scheduled catalogue checks also refresh changed details. Turning the option off keeps the current values and restores the default policy for future edits. **Roll back** restores the original migration snapshot, so avoid using it to undo an individual edit.

Wizarrd tracks catalogue matches and missing releases separately. A missing or upcoming entry only becomes a playable Pagewave book after a recording has been added to Audiobookshelf and indexed.

**Default cover behaviour**

Pagewave fetches covers for existing linked books and new additions in the background during catalogue checks. **Settings → Connections → Sync now** also checks for replacement artwork. Books imported individually through Browse fetch artwork on import and when the owner opens Pagewave. Your chosen covers take priority. Use **Change cover → Restore original cover** to reveal the latest server artwork. Cached images remain available offline, and a missing or unreadable image leaves the last good cover in place.

#### Switch an existing Windows library

1. In the owner profile, pause playback and finish imports. [Back up your library](#storage-and-backups) and keep the original audio. Confirm the server has finished scanning.
2. Open **Settings → Connections → Audiobookshelf → Connect**. Use the address that opens the server in your browser, including the port or base path. After sign-in choose **Preview migration**. If already connected, open **Settings → Connections** and scroll to **Audiobookshelf library**.
3. Check every page of matches. Pagewave checks the title, author, track filenames and duration. The middle list lets you choose a local recording with a similar duration, a previously streamed copy, or **Add as new book**. If an edition differs, keep it separate. New entries start at the server position.
4. The right column shows what will happen to each position. If both versions already have different progress, choose **PC**, **Server** or **Decide later**. A selected local position will be sent to your account. Check **Show only Audiobookshelf books** to hide unrelated entries and suspend local folder imports.
5. Choose **Save and sync**. A snapshot is taken before applying changes. Matched books keep their Pagewave ID, personal artwork, EPUB, notes, bookmarks, ratings and shelf placements. Existing listening history stays in Pagewave. The owner’s position and completion status sync with the server. Other Windows listeners keep separate progress. The choice of visible books applies to the shared library.

![Preview showing a local position that will be sent to Audiobookshelf](images/abs-migration.png)

#### Listen and sync

- On [Android or Fire TV](firetv.md#audiobookshelf-handoff), sign in directly to the **same Audiobookshelf account**. Pause before switching devices. For a single listener use one account across devices. Separate listeners should have their own server accounts.
- Windows checks the catalogue when the owner opens Pagewave and approximately every ten minutes. Positions sync every 15 seconds and after pausing. **Settings → Connections → Sync now** checks both immediately. **Review positions** shows conflicting times. Pause the book before choosing which time to use. Avoid simultaneous playback of the same book on different devices.
- For offline use, choose **⋯ → Download for offline use** on a linked book. Reconnect to sync. If a book disappears from the server, its library data is preserved. Clear **Audiobookshelf only** to see hidden books alongside your synced ones. This also re-enables local imports. Keep the original local folder scan setting off if you do not want the originals added again.
- **Roll back** restores all Windows profiles from the pre-migration snapshot. It leaves server progress and audio files alone. Pagewave also saves a copy of the later Windows state. These private files are named `before-abs-*.json` and `after-abs-*.json` under `%LOCALAPPDATA%\Bookrest`. Keep these files private.

### Jellyfin

Enter your server, username and password, then pick a library and folder. Your server account needs permission to play audio. Downloading also requires download permission.

### Google Drive

If you already have a synced Drive folder on your PC, use **Add folder**. For direct Drive access, set up a desktop OAuth client.

1. Enable the [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) in a Google Cloud project.
2. Configure the OAuth audience and add your email as a test user if applicable. In [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients), create a **Desktop app** client.
3. Download the client JSON. In Pagewave choose **Choose client JSON** and complete the browser sign-in. Keep the file private. Pagewave requests read-only access to browse and stream existing files. See [Google’s desktop sign-in guide](https://developers.google.com/identity/protocols/oauth2/native-app) for background.

### Streaming and offline use

Choose a title to stream or select **Download** to keep a copy on this PC. Tick multiple files in a folder to combine them in the order displayed. Book details also let you download a previously streamed title. Streaming requires seekable original files in a playable format.

Shelves, bookmarks, ratings and statistics stay on your PC. Only linked Audiobookshelf books sync position and completion with the server. Disconnecting a provider removes its saved sign-in here. Offline copies remain available.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| **Space** | Play or pause |
| **[** / **]** | Slow down or speed up by 0.05× |
| **Ctrl+,** | Open Settings from the library |
| **Ctrl+O** | Add files |
| **Ctrl+K** | Find books, notes, actions and settings |
| **Ctrl+F** | Search a library shelf or the open EPUB |
| **Ctrl+Shift+F** | Find earlier mentions of the name selected in the EPUB |
| **Ctrl+Shift+S** | Sync the selected EPUB word to the current audio position |
| **Ctrl+B** | Bookmark the audio time and available text |
| **Ctrl+Shift+B** | Open the Reading desk |
| **Ctrl+Shift+M** | Toggle the mini player |
| **F11** | Enter or exit immersive playback outside the EPUB reader |
| **Ctrl+← / Ctrl+→** | Skip back or forward (15 seconds by default) |
| **Ctrl+J** | Search the current book’s chapters and bookmarks |
| **Shift+← / Shift+→** | Previous or next chapter |
| **← / →** or **Page Up / Page Down** | Turn pages in Pages mode |
| **Ctrl+Z** | Undo a seek |
| **Esc** | Close a panel, collapse the expanded player, leave the reader or exit the mini player |

## Library and playback

Open **Settings**. Use the back arrow in a panel to return to Settings. You can adjust **Soundscapes** here too.

![Settings categories and True black switch](images/settings-new.png)

### Playback

**Settings → Playback** controls chapter time, queue autoplay, sleep timer options and the starting speed for new books. Books you’ve already played keep their own speeds.

- **Prioritise headset controls** is optional. If another app takes your media keys, enable this to reserve play/pause, stop and previous/next for Pagewave until it closes. Leave it off to let Windows choose the active app.

- **Smart resume** replays ten seconds when you press Play after at least five minutes away. Your saved position stays intact until you catch up. An explicit seek chooses a new position. Turn the switch off to resume exactly where you paused.

### Storage

Open **Settings → Library & files → Storage** or choose **View storage** in Connections. Select **Refresh** to check again. Only the library owner can open this view.

- **This PC** shows Pagewave’s data folder, including downloads, artwork, reader files, backups and cache. Imported audio on local drives is counted separately, once per file.
- **Audiobookshelf** shows the size of each accessible library reported by the server. A mapped drive on the same server shows its own capacity and free space. Its used space includes other files on that drive.
- **Google Drive** shows file usage and the account quota when available. **Jellyfin** shows the primary audio files for linked items that report a size.

Sizes use decimal units (1 GB = 1,000,000,000 bytes). A downloaded book can use space on both the server and the PC.

### Offline downloads

**Settings → Offline downloads** shows the space used by each downloaded book. Choose **Remove** and confirm to remove the managed local audio. Pagewave keeps the library entry, ratings, bookmarks and position. Reconnect to the original service to stream or download it again.

### Backup & relink

Open **Settings → Backup & relink**.

![Relink moved books, export a backup or restore one](images/library-tools.png)

- **Relink moved books** checks a folder and its subfolders for files with matching names and durations. Review the list and untick anything you do not want to change. Use this before importing or scanning the new folder. Ambiguous, already assigned or incomplete matches are skipped. For an individual book, use **⋯ → Relink moved files**. Update your startup folders separately in **Settings → Library folders**.
- **Export library backup** saves a private `.pagewave` file containing file references, book details, listening positions, bookmarks, ratings, reading settings for attached books and shelves. It can include personal notes and paths. Keep it somewhere private. Audio, artwork, EPUB contents, login credentials and listening statistics are separate.
- **Restore from backup** previews how many books will be updated or added. Confirm to restore your saved entries and layout. Other books remain in your library. Only open backups you trust. After a move, relink changed audio paths and reconnect online services. Pagewave saves the previous library as `before-restore.json` in its profile.

## Storage and backups

Pagewave still uses `%LOCALAPPDATA%\Bookrest` for compatibility with earlier libraries. Close Pagewave before backing up. Save your original audio and EPUB files separately.

| Location in the profile | Contents |
| --- | --- |
| `library.json` and `library.json.bak` | Current library and previous save, including positions, shelves and local file paths to skip at startup |
| `folders.json` | Folders selected for local audio scans |
| `Reader`, `Frames` and `Covers` | Extracted EPUB text, small local copies of framed photos and cached artwork |
| `Waveforms` | Cached sound levels. You can delete this folder with Pagewave closed and the app will rebuild it as needed. |
| `Downloads` | Offline copies from connected libraries |
| `Connections` | Credentials protected by Windows DPAPI for the signed-in user |

Removing a book, picture or EPUB can leave cached files on disk. Uninstalling via **Windows Settings → Apps → Pagewave** keeps the profile. To clear saved sign-ins, disconnect services before uninstalling.

[Back to Pagewave](../README.md)
