<p align="center">
  <img src="docs/images/pagewave.svg" width="100%" alt="Pagewave listening fox · Windows, Android, Fire TV and Companion">
</p>

[Discover and requests](docs/discover.md) · [Pagewave Admin and migration](docs/pagewave-admin.md)

[Find a book, compare editions and continue on another device](docs/reading-across-devices.md) · [Share devices, read together and choose by ear](docs/shared-reading.md)

<p align="center">
  <strong>Build a shelf of your own audiobooks.</strong><br>
  Read along on your PC, then pick up the same chapter on your phone or TV.
</p>

<p align="center">
  <strong><a href="https://github.com/jetrocket1/pagewave/releases/download/v26.14.0/Pagewave-26.14.0-Setup-x64.exe">Download for Windows x64</a></strong>
  &nbsp; · &nbsp;
  <strong><a href="https://github.com/jetrocket1/pagewave/releases/download/v26.14.0/Pagewave-26.14.0-Android.apk">Download for Android &amp; Fire TV</a></strong>
  &nbsp; · &nbsp;
  <a href="https://github.com/jetrocket1/pagewave/releases/download/v26.14.0/Pagewave-26.14.0-Pi.tar.gz">Companion for Linux</a>
  &nbsp; · &nbsp;
  <a href="https://github.com/jetrocket1/pagewave/releases">Release notes &amp; checksums</a>
</p>

<p align="center">
  <a href="docs/guide.md"><img src="docs/images/library.png" width="71%" alt="Pagewave library on Windows"></a>
  <a href="docs/firetv.md#install-on-a-phone"><img src="docs/images/android-player.png" width="26.6%" alt="Android player showing Winter at the Glasshouse with a chapter timer and download button"></a>
</p>

<p align="center">
  <a href="docs/README.md"><strong>All guides</strong></a> ·
  <a href="docs/guide.md">Windows</a> ·
  <a href="pi/README.md#open-on-iphone">iPhone</a> ·
  <a href="docs/wizarrd.md">Wizarrd</a> ·
  <a href="docs/firetv.md">Phone and Fire TV setup</a> ·
  <a href="docs/connect.md">Pair a device</a> ·
  <a href="docs/guide.md#keyboard-shortcuts">Shortcuts</a> ·
  <a href="https://github.com/jetrocket1/pagewave/issues">Get help</a>
</p>

## Start listening

**Windows** · Install on Windows 10 (1809 or later) or Windows 11, x64. Drop an MP3, M4B or folder onto the library and press play. Your files stay where they are. You don’t need a Pagewave account. The installer is unsigned, so Windows may show an unknown publisher. [Check the installer](docs/guide.md#install-on-windows).

**iPhone** · If Audiobookshelf runs on your Raspberry Pi, [open Companion in Safari](pi/README.md#open-on-iphone) and add it to your Home Screen. The PC can stay off. For a Windows library, use [Pagewave Connect](docs/connect.md#pair-your-phone-or-tv) while the PC is awake. [Trouble signing in?](pi/README.md#troubleshoot-sign-in)

**Android phone** · Install the APK on Android 7.1 or later. Open a book, tap **Download** and wait for it to appear in **Downloads**. You can now listen with your phone locked and your PC switched off. [Take a book offline](docs/firetv.md#offline-listening-on-a-phone).

**Fire TV** · Install the same APK on an Android-based Fire TV running Fire OS 6 or later. Use the remote to browse, skip chapters and set a sleep timer. For Vega OS or a TV without Android, try the [browser player](docs/connect.md#pair-your-phone-or-tv) on your home network. [Fire TV installation](docs/firetv.md#fire-tv).

Already installed? On Windows, open **Settings → Pagewave → Updates → Check now**. On Android and Fire TV, open **Settings → App updates → Check now**. If your version predates v26.0.1, install the [current APK](https://github.com/jetrocket1/pagewave/releases/tag/v26.14.0) over it once. [How updates work](docs/firetv.md#update-from-pagewave)

## Find a missing book

Choose **My Library → Find a book** on Windows to search by title, author or series. For missing volumes open **My Library → Series → Missing books** on Windows or **Missing books** on [Android and Fire TV](docs/wizarrd.md#on-android-and-fire-tv) or [iPhone Companion](docs/wizarrd.md#on-iphone). Use **Search** beside a missing volume or **Find a book** to explore a new series. To [search the whole series](docs/wizarrd.md#search-a-whole-series), select **Search series** beside its name, choose your recordings and approve them together. In **Activity**, follow its progress, pause it or review the completed recording before adding it to Audiobookshelf.

[![Pagewave Activity with a live download, Pause and Cancel](docs/images/live-download.png)](docs/wizarrd.md#track-the-download)

[Illustrated Wizarrd guide](docs/wizarrd.md) · [Printable guide (PDF)](docs/Pagewave-Missing-Books-Guide.pdf) · [Server dashboard](docs/automatic-downloads-plan.md#server-dashboard) · [Server setup and compatibility](pi/wizarrd/README.md)

This optional workflow needs a configured Wizarrd server. Search and approval require the Pagewave integration. Only approve audio you have permission to download and share.

## What’s new in Pagewave

**[v26.14.0 · Listening plans and server health](docs/pagewave-26-14.md)** · Queue a chapter, save audio for a trip and vote on the next book with your group. Owners can check playback, preview approval rules and choose each book on a Family profile. Update Companion first, then your players.

**v26.9.1 · Playback and previews** · [Try a book for 30 seconds](docs/guide.md#when-a-book-counts-as-started) before it enters your history. Companion also improves [Lock Screen playback and buffering](docs/data-streaming.md#lock-screen-playback-on-iphone-and-ipad). Update Companion first, then your players.

**v26.9.0 · TBR and Favourites** · [Save a book for later](docs/guide.md#tbr-and-favourites). Tap the book with a plus to build a private reading list or the heart to mark a favourite. Save titles from your library, the player or Find a book. Saving a title won't request a copy or start a download.

**v26.7.0 · Pick up where you left off** · [Explore Pagewave 26.7](docs/pagewave-26-7.md). Compare saved positions, check your downloads before a trip and move between your TV and phone. Personalise Home, use the simple player or save your exact EPUB passage. Friends can plan a Listen Party and add it to a calendar. Server owners can set up future Companion updates from Admin.

**v26.3.0 · Listening on the move** · [Data & Streaming](docs/data-streaming.md) lets you choose mobile and Wi-Fi quality separately, recover from short connection drops and save the next book over Wi-Fi. Companion adds a device-aware dark theme, larger library covers and updated controls for Find a book, Friends and Listen Party.

**v26.2.1 · Manage stalled requests** · Windows, Android and Fire TV now show when a supported server can safely stop a search or clear a stopped download. [Manage a book request](docs/discover.md#manage-a-stalled-request) without interrupting other listeners.

**v26.2.0 · Find a book** · [Compare editions](docs/discover.md#find-a-book) by narrator, running time and series number. Switch between audiobooks and EPUBs, open a copy you already have or add a shared audiobook. The updated search works with touch, a keyboard or a TV remote.

**v26.1.1 · Shared audiobook requests** · Open **Find a book**, add an audiobook and follow it from approval to your library. [Enable one shared copy and track progress](docs/discover.md#shared-audiobook-requests). Offline downloads are a personal choice.

**v26.0.0 · Read and listen across devices** · [Find the right edition](docs/reading-across-devices.md), compare three narrators and hand playback to another device. [Protect a shared profile](docs/shared-reading.md), follow TV audio on your phone, or plan a listening group with chapter notes and a vote on meeting times.

**v25.0.0 · Listen together** · [Listening groups](docs/listen-together.md) keep a bookmark, queue and schedule for friends. Plan a chapter break, pass the controls, discuss the book and catch up privately. [My statistics](docs/reading-journey.md#my-statistics-on-the-server) adds chapter coverage, party recaps, personal insights, achievements and optional group challenges. Update Companion and the apps together.

**v24.14.1 · Listen Party** · Faster recovery when networks change, better timing for late joins and fewer interruptions when a listener buffers.

**[v24.14.0 · Discover and Admin](docs/pagewave-admin.md)** · Search directly in Discover, browse distinct recommendations and see live and recent listening together on Overview. Manage sessions under **Listeners → Listener devices**.

**[v24.12.0 · Listen Party 2.0](docs/friends.md#listen-party)** · Start together after a short countdown, see how everyone’s connection is doing and choose whether to pause the room when someone buffers.

**[v24.11.0 · Discover 2.1](docs/discover.md#understanding-search-results)** · Follow your request, compare recordings and see which sources need attention.

**[v24.10.1 · Discover search fixes](docs/discover.md#comparing-editions)** · Windows owner searches now display results. Discover filters podcast listings from audiobook matches.

**[v24.10.0 · Discover 2.0](docs/discover.md#comparing-editions)** · Search by series number, compare editions and choose a narrator.

**[v24.9.1 · Companion book options](docs/friends.md#companion-book-options)** · Open the player’s **•••** menu for bookmarks, transcripts, offline copies and Smart Resume.

**[v24.9.0 · Pick up where you left off](docs/friends.md#smart-resume-and-offline-audiobooks)** · Smart Resume, offline audio checks, optional next-volume downloads and chapter selection before starting a Listen Party.

**[v24.8.1 · Choose a Listen Party book](docs/friends.md#listen-party)** · Browse recent listens and search by title, author or series on Windows, Android and Fire TV. Check the starting time before you host.

**[v24.8.0 · More ways to go offline](pi/README.md#pagewave-offline)** · Save shared podcast episodes, readable EPUBs, comics and manga on a personal device. In Companion, choose a Listen Party book by cover, recent play, title, author or series.

**[v24.7.1 · Offline audiobooks for friends](pi/README.md#pagewave-offline)** · Hosts can allow in-app downloads of every audiobook each listener can play. Includes future friends and new books. Update Companion only.

**[v24.7.0 · Pagewave Offline](pi/README.md#pagewave-offline)** · Save approved audiobooks in Companion, Windows, Android and Fire TV. Listen without a connection and sync when you return.

**[v24.6.0 · Remember your place](pi/README.md#library-toolbar)** · Launch on Home. Open Library to pick up at the book, show, episode or comic you were browsing across Companion, Windows, Android and Fire TV.

**[DarkPeers seeding](docs/pagewave-admin.md#media-health)** · Open Pagewave Admin on your home network to check book queues and, with the optional collector, DarkPeers seeding progress, account totals and server resources. This release updates Companion only.

**[v24.1.0 · Pagewave Discover](docs/discover.md)** · Search your shelf and external catalogues from one place, find gaps in a series and follow requests across Windows, Companion, Android and Fire TV. Filter audiobook and EPUB results separately. Pagewave checks the chosen edition and can retry empty searches before submission.

**[v22.4.0 · Listen Party in the audiobook player](docs/friends.md#listen-party)** · Companion, Android and Fire TV use their regular audiobook layouts for shared playback. Minimise and reopen a party in Companion. Friends opens on your profile across all apps. Find the shared catalogue under Discover.

**[v22.3.0 · Invite friends to listen](docs/friends.md#listen-party)** · Invite a friend from the player, join from an in-app notification and see who is in the room. Windows keeps the audiobook dock and your own volume control visible.

**[v22.2.0 · Listen Party](docs/friends.md#listen-party)** · Use full-screen audiobook controls together and keep your personal place. Owners can review live rooms and 30 days of party activity in [Pagewave Admin](docs/pagewave-admin.md#listen-parties).

**[v22.1.0 · Audio processing](docs/pagewave-admin.md#audio-processing)** · Follow AI transcription and CavaAlign on the home network. Check the current title, remaining work and estimated times in Pagewave Admin.

**[v22.0.0 · Pagewave Discover](docs/discover.md)** · Find an audiobook or EPUB, add eligible editions to your shared library and see recommendations based on your listening. Search indexed narration and jump to a passage in the player. Smart Inbox can process multiple imports on a home server.

**v21.7.4 · iPhone Lock Screen playback** · If the playback clock stalls after you press Play, Companion tries to resume at the same position and speed. Only Companion needs updating.

**[v21.7.3 · Listener views](docs/pagewave-admin.md#daily-checks)** · Switch between active and recent listeners on Overview, or let Auto follow playback. Only Companion needs updating.

**[v21.7.2 · Recently active listeners](docs/pagewave-admin.md#daily-checks)** · See the last book each friend played when nobody is streaming. The dashboard adapts to desktop and mobile screens. Only Companion needs updating.

**[v21.7.1 · Pagewave Admin](docs/pagewave-admin.md#daily-checks)** · See active listeners at the top of Overview. Only Companion needs updating.

**[v21.7.0 · Continue menus](docs/discover.md#remove-accidental-starts)** · Use the three dots on a book, episode or comic to remove it from Continue and keep your place.

**[v21.6.0 · Trusted EPUB requests](docs/discover.md)** · Enable EPUB automation separately for each listener. Pagewave checks the edition before adding a free EPUB to its matching shared audiobook.

**[v21.5.0 · Discover and Pagewave Admin](docs/discover.md)** · Invite listeners, grant request access individually and follow audiobook and EPUB requests through review. Hide unfinished titles from Continue across devices without losing your place. Update Companion to use the new services.

**[v19.5.0 · Smart Inbox for comics and manga](docs/guide.md#automatic-comic-matching)** · Companion checks new files, fills in verified credits and publishes clear matches. Review uncertain issues at home. No desktop or TV update required.

**[v19.4.1 · BookVault cleanup protection](docs/wizarrd.md#bookvault)** · [Wizarrd upgrade](https://github.com/jetrocket1/pagewave/releases/download/v19.4.1/Pagewave-19.4.1-Wizarrd.tar.gz) for all clients. Cleanup stays locked without 72 hours of tracker-confirmed credit.

**[v19.4.0 · BookVault](docs/wizarrd.md#bookvault)** · Search BookVault in Find a book, check the account ratio, follow seeding progress and protect private transfers during cleanup. [Wizarrd upgrade with Companion](https://github.com/jetrocket1/pagewave/releases/download/v19.4.0/Pagewave-19.4.0-Wizarrd.tar.gz)

**[v19.3.0 · Read comics with Friends](docs/friends.md#shared-comics-and-manga)** · The host can share the entire published shelf. Read online on any app with your own progress, bookmarks, ratings and reading preferences.

**[v19.2.3 · Windows, Android and Fire TV](docs/friends.md#browse-shared-books)** · Browse Friends by cover, search shared books and find your queue in Shelves. Owners can [continue reading comics and manga](docs/guide.md#comics-and-manga) from the last saved page in Library.

**[v19.2.2 · Companion](docs/friends.md)** · Browse shared covers and start a Listen Party in Friends. The owner can [continue reading comics and manga](docs/guide.md#comics-and-manga) from the saved page in Library.

**[v19.2.1 · Companion](docs/podcasts.md#stream-while-the-owner-is-signed-out)** · Let friends stream downloaded episodes even when the host is signed out. Library shows the last audiobook or episode for the selected tab. Home keeps both shortcuts.

**[v19.1.0 · Continue listening](docs/podcasts.md#companion-player-and-covers)** · Pick up an audiobook or podcast directly from Home. Episodes open in a full player with familiar playback controls, show artwork and notes.

**[v19.0.1 · Companion podcast player](docs/podcasts.md#companion-player-and-covers)** · Tap the mini-player to seek, skip or add a note. New shows pick up RSS artwork, and you can fill missing covers at home.

**[v19.0.0 · Comics & manga](docs/guide.md#comics-and-manga)** · Import volumes privately, read right-to-left or in spreads, and pick up on another device. Originally available to the owner only.

**[v18.1.0 · Server Manager](docs/reliability.md#server-manager)** · Test encrypted settings backups, prepare a server move and monitor hardware on your home network. Media stays in place.

**[v17.7.0 · Smart Inbox chapters and live progress](docs/wizarrd.md#smart-inbox)** · Combine numbered audio tracks into a single M4B with named chapters. Follow the work and review cleanup on Windows, Companion, Android and Fire TV.

**[v17.6.0 · Synced speed and podcast storage](docs/podcasts.md#keep-the-newest-seven)** · Pick up your preferred audiobook speed on another device. Hosts can keep just the newest seven downloads per podcast.

**[v17.5.1 · Faster Companion](pi/README.md#using-the-player)** · Filter large libraries more quickly and keep your audiobook speed between books and updates.

**[v17.5.0 · Podcasts, Statistics and Listen Party](docs/friends.md#listen-party)** · Resume a show, compare listening time across devices and preview your shared book before hosting.

**[v17.4.0 · Find a book, Missing books and Settings](docs/friends.md#find-a-book-missing-books-and-settings)** · Search the catalogue, check gaps by series and reach your home tools faster.

**[v17.3.0 · Library, Now Playing and Friends](docs/friends.md#browse-shared-books)** · Search and filter your shelf, pick up your current book and explore shared collections. Companion and Windows load collection artwork as you open it. Android and Fire TV put Friends shortcuts together in a remote-friendly layout.

**[v17.2.0 · A new Home for Companion, Android and Fire TV](docs/friends.md#browse-from-home)** · Resume your book from its cover, browse your most popular genres by book count and jump straight to a filtered library.

**[v17.1.0 · Listen Party on Home](docs/friends.md#listen-party)** · Open a room from Home, listen with your screen locked and pause privately as a guest. [Smart Inbox](pi/README.md#smart-inbox-worker) also picks up approved reviews and batches sooner. Windows Home puts your current book beside genre shortcuts and separates listening from library tools. [Owners can use Friends](docs/friends.md#listening-as-the-server-owner) with their existing sign-in.

**[v17.0.0 · Listen Party](docs/friends.md#listen-party)** · Start a private listening room, invite friends with a code and play the same recording together. Keep your own place or save the party position when you leave.

**[v16.5.0 · Listening progress](docs/friends.md)** · See each friend’s last book, cover, elapsed time and progress bar on the home dashboard.

**[v16.4.0 · Last streamed](docs/friends.md)** · Open the home server dashboard on Windows or Companion to see the latest title and listening time for each friend, including signed-out listeners.

**[v16.3.0 · Rating sharing](docs/friends.md#friends-ratings)** · Share new ratings automatically, include existing scores in one step or keep them private. Covers show your score and the Friends average. Series stacks combine votes across volumes.

**[v16.2.1 · Friends ratings on covers](docs/friends.md#friends-ratings)** · Browse shared ratings directly in Library. Choose **Friends · highest rated** to see top picks first on Windows, Companion, Android and Fire TV.

**[v16.2.0 · Friends ratings](docs/friends.md#friends-ratings)** · See the average and vote count beside your own rating on Windows, Companion, Android and Fire TV. Choose which books you want to rate together. Existing scores stay private.

**[v16.1.1 · Stay signed in through Companion updates](pi/README.md#keep-me-signed-in)** · Friends can stay signed in for up to 30 days by default. Untick the option on a shared device. Companion retries brief interruptions while opening your library.

**[v16.1.0 · Podcasts in Home and Library](docs/podcasts.md)** · Resume your current episode from Home. Switch between Audiobooks and Podcasts in Library, browse shows by artwork and play an episode directly. Hosts control podcast sharing.

**[v15.4.2 · Series grouping](pi/README.md#group-by-series)** · Newly imported volumes can join an existing stack while Series Health catches up. Windows, Companion, Android and Fire TV check the series name, author and edition before matching.

**[v15.4.1 · Owner sharing](docs/friends.md#share-as-the-host)** · Hosts can opt in to Listening now, choose a display name and emoji, and share their current book with friends who can play it. Start in **My sharing**.

**[v15.4.0 · Listening now](docs/friends.md#listening-now)** · See what friends choose to share on Home. Select a book to listen from your own saved place. Sharing starts off for everyone. Update Companion and the apps to get the new row.

**[v15.3.0 · Series stacks](pi/README.md#group-by-series)** · On iPhone Companion, Android and Fire TV, open **Library → Group by series**. Browse in reading order, see completion progress and combine stacks with search, genre filters and sorting. Windows already has this view.

**[v15.2.3 · Request a book](docs/friends.md#request-a-book-from-home)** · Friends with request access can open book requests directly from Home on Windows, iPhone Companion, Android and Fire TV. Update Companion on the host as well as the apps.

**[v15.2.2 · Download queue](docs/wizarrd.md#download-queue)** · Activity shows which jobs are waiting for a slot, retrieving metadata or finding peers. Hosts can configure a local tracker list, repair selected empty jobs and keep stalled transfers from occupying all three download slots.

**[v15.2.1 · Jackett search results](docs/reliability.md#upgrade-an-existing-pi)** · The Pi integration now recognises Jackett links with or without a final slash. Hosts can update Wizarrd alone. All client downloads remain at v15.2.0.

**[v15.2.0 · Search recovery](docs/wizarrd.md#direct-jackett)** · Search health distinguishes connection failures from rate limits and access refusals. A confirmed Prowlarr connection failure no longer ties up the direct Jackett route for hours. Hosts should use the [combined Pi upgrade](docs/reliability.md#upgrade-an-existing-pi).

**[v15.1.0 · Listening now](docs/friends.md)** · See what friends are streaming, their devices and playback progress in the owner dashboard at home. Recently active sessions appear separately for 15 minutes. Update Pi Companion and Windows. The Android and Fire TV package remains on v15.0.0.

**[v15.0.0 · Search reliability](docs/wizarrd.md#direct-jackett)** · Choose a direct Jackett route on a supported Pi, see which source is waiting and reuse recent results. [Mark a book finished on a date you choose](pi/README.md#completion-and-in-progress) from Companion, Android or Fire TV. Removing a title from In progress now follows your account across devices with journal sync enabled.

**[v14.9.3 · iPhone lock-screen playback](pi/README.md#open-on-iphone)** · The Home Screen version of Companion lets iOS pause and resume the current audio directly. Only the Pi package changes.

**[v14.9.2 · Owner shortcuts](docs/wizarrd.md#smart-inbox)** · Find Smart Inbox beside Audiobooks and EPUBs on your home network. Only the verified owner can review the Inbox.

**[v14.9.1 · Smart Inbox cleanup](docs/wizarrd.md#smart-inbox)** · Review the original files after Audiobookshelf indexes a verified copy. Keep them or approve removal individually or in groups of up to 20 imports.

**[v14.9.0 · Smart Inbox](docs/wizarrd.md#smart-inbox)** · Copy audiobooks and EPUBs to a private drop folder. The Pi checks the files, imports verified matches and sends uncertain editions to the owner for review on Windows, Companion, Android or Fire TV.

**[v14.8.0 · Search recovery](docs/wizarrd.md#source-recovery)** · See why a source paused. Choose **Retry when available** to let the Pi repeat a failed search once, even with the app closed. Review results or cancel the wait from **System health → Searches**.

**[v14.7.1 · Share a whole audiobook library](docs/friends.md#library-sharing)** · Hosts can opt in to sharing one Audiobookshelf library with invited friends. New audiobooks appear after a scan, including explicit titles and attached EPUBs. Two friends can stream the same book and keep their own places. This update is for Pi Companion only. Existing servers keep tag-based sharing unless the host changes it.

**[v14.7.0 · Background searches](docs/wizarrd.md#background-searches)** · If an individual search takes more than 20 seconds, keep browsing. Open **Find a book → Background searches** to see early matches and return to the results when they’re ready. Available on Windows, iPhone Companion, Android and Fire TV.

**[v14.6.0 · Friends requests](docs/friends.md#fulfilling-a-request)** · See pending requests in the Windows notification centre or tap the bell in home Companion. Choose **Approve & fulfil** for a verified match or handle it manually. Eligible requesters get an inbox alert when the book is ready. Hosts using Wizarrd need the [combined Pi upgrade](docs/reliability.md#upgrade-an-existing-pi).

**[v14.5.0 · My profile](docs/friends.md#my-profile)** · Friends can change their own password, sign out other devices and edit their listening profile in Companion, Windows, Android and Fire TV.

**[v14.4.0 · Friends account management](docs/friends.md#manage-a-listener)** · New listeners set their own passwords. Hosts can rename a listener and issue a private reset link from home.

**[v14.3.1 · Welcome to Pagewave Friends](docs/friends.md#connect-in-the-app)** · After accepting an invitation, see your server domain, account name and setup instructions for each device. This update only requires Pi Companion.

**[v14.3.0 · CavaAlign progress](pi/README.md#alignment-progress)** · Owners can check the active chapter, remaining books and estimated time to finish on Windows, Companion, Android and Fire TV, including linked devices away from home.

**[v14.2.0 · CavaAlign read-along](pi/README.md#local-narration-timing)** · The optional Pi worker matches narration to EPUB passages once for Windows, Companion, Android and Fire TV. Readers keep estimated timing while a chapter is processing.

**[v14.1.0 · Companion read-along](pi/README.md#read-while-listening)** · Read a page at a time, follow narration automatically or swipe to browse. Tap Sync this page to correct drift.

**[v14.0.1 · Friends navigation](docs/friends.md#listen-with-friends)** · Start from a shorter menu, stop samples directly and keep your place in open lists when you add a book to the queue.

**[v14.0.0 · Pagewave Friends](docs/friends.md#friends-in-v14)** · Set individual library and playback limits, see active streams from home and take your queue, requests and listening preferences between devices.

**[v13.3.2 · Friends Companion](docs/friends.md#resume-in-companion)** · Tap Listen to return to the player or reopen your last shared audiobook at your saved place.

**[v13.3.1 · Home services](pi/README.md#owner-settings)** · Use the Companion cog or Home services in the app settings to check your Pi, manage friends, link devices and review downloads. Owner tools are available on the home network.

**[v13.3.0 · Find an EPUB](docs/wizarrd.md#epub-discovery)** · On your home network, open **Find a book → EPUBs** to search by title or author, review matches and preview the text before import. [Trusted owner devices](docs/friends.md#listen-as-the-owner-away-from-home) can sign back in with a password after a session expires.

**[v13.2.0 · Flip the cover to read](pi/README.md#read-while-listening)** · In Pi Companion, tap a cover marked **Read EPUB** to open the text while the audiobook plays. Browse sections, adjust the type and return to your last reading position on this device. Friends with EPUB access can read attachments on shared books.

**[v13.1.0 · Listen away from home](docs/friends.md#listen-as-the-owner-away-from-home)** · Link a private browser from home, then pair your own apps for access to your library. Friends still see only shared titles. Windows puts Pagewave Server first in Connections and brings Series health and a quick series jump to both library views.

**[v13.0.1 · Missing books](docs/wizarrd.md#series-health)** · See gaps from your library alongside monitored series. Search a missing book without following its series. A shared edition appears once with its other reading order.

**[v13.0.0 · Series health](docs/wizarrd.md#series-health)** · Browse a series and its subseries with independent numbering. Review missing or conflicting details, lock a grouping and undo corrections. Install the [combined Pi upgrade](docs/reliability.md#upgrade-an-existing-pi) for automatic checks.

**[v12.9.0 · Source manager and intelligent search](docs/wizarrd.md#check-another-source)** · Choose and test sources, check response times, search by narrator or ISBN and spot possible incomplete editions. Includes the v12.8.0 controls. Use the [combined Pi installer](docs/reliability.md#upgrade-an-existing-pi) if you run Wizarrd.

**[v12.7.0 · Search both sources](docs/wizarrd.md#check-another-source)** · Compare Wizarrd recordings, the shared shelf and live listings in one search on Windows, iPhone, Android and Fire TV. Choose which results appear first in **Find a book → Sources & limits → Search sources**.

**[v12.6.1 · Discovered series](docs/wizarrd.md#discovered-series)** · Review suggestions in Missing. Upcoming and Activity now show just the releases or transfers you came to see.

**[v12.6.0 · Download a series once](docs/wizarrd.md#download-a-series-once)** · Approve strong matches in one go and let the Pi import verified recordings. Add [your own genre tags](docs/guide.md#owner-genre-tags) without changing Audiobookshelf.

**[v12.5.0 · Browse by genre](docs/guide.md#browse-by-genre)** · Pick a genre on Windows, iPhone Companion, Android or Fire TV. Books with several genres appear in each one and keep a single listening position.

**[v12.4.0 · Download readiness](docs/reliability.md#download-readiness)** · Review a recording or a whole series to see whether the Pi can take the download. Expand the status for details and a manual recheck. Install the [combined Pi update](docs/reliability.md#upgrade-an-existing-pi) for full checks.

**[v12.3.0 · Search reliability](docs/reliability.md#connection-history)** · See recent source checks, retry delays and transfers holding up VPN recovery. Recovery alerts require a live response.

**[v12.2.0 · A second place to look](docs/wizarrd.md#check-another-source)** · From an edition in Find a book, check the public audiobook shelf at I Am Going To Read or search its live listings. The optional lookup works independently of your usual recording sources and has no download controls.

**[v12.1.0 · Native Pagewave Server](docs/friends.md#connect-in-the-app)** · Accept an invitation once, then stream directly in Windows, Android or Fire TV. Hosts can choose a username while inviting someone. Sign in with a password or use a five-minute pairing code on Android and Fire TV.

**[v12.0.0 · Pagewave Friends](docs/friends.md)** · Invite a small group to a shared library via a private HTTPS site. Each listener gets personal progress and shelves. Review requests, recommend books, chat in progress-gated clubs and join a monthly listening challenge. The optional Friends service starts disabled. Use the browser for group activity, requests and host administration.

**[v10.7.0 · Series discovery](docs/wizarrd.md#discovered-series)** · See which volumes you own, search the missing ones and choose whether to monitor future releases. The optional Pi check covers existing books and new arrivals.

**[v10.6.1 · Search and import checks](docs/reliability.md)** · See the current status and the next step in Find a book. The combined Pi update also fixes new import folders for titles with colons on Windows-compatible drives.

**[v10.6.0 · VPN monitoring and failover](docs/reliability.md#vpn-monitoring-and-failover)** · Check your VPN server and recovery status in Search health. An optional Pi monitor can switch Proton P2P servers after repeated network failures, with checks for active transfers and imports.

**[v10.5.0 · Search filters and source recovery](docs/reliability.md#filter-search-results)** · Narrow editions by narrator and runtime. Prefer M4B or filter by format, strong matches and unabridged labels. The Pi spaces requests and reuses recent results across devices.

**[v10.4.0 · Recording checks and match details](docs/reliability.md#recording-checks)** · Follow track checks in the background, see what matched before choosing an edition and review gaps or archive warnings before import.

**[v10.3.0 · Source cooldowns and saved recordings](docs/reliability.md#source-cooldowns-and-saved-recordings)** · See when a paused source will be checked again, save your selection and review it once the source recovers.

**[v10.2.0 · Cleanup alerts and group review](docs/reliability.md#alerts-and-group-approval)** · Get an alert when duplicates are ready. Choose **Review all** to see the eligible titles and total size, then approve the group with one confirmation.

**[v10.1.0 · Review duplicate downloads](docs/reliability.md#review-duplicate-downloads)** · Under **Find a book → System health → Cleanup**, set a review delay and check which stopped transfers have verified library copies. Each removal requires your approval.

**[v10.0.0 · Reliable downloads and imports](docs/reliability.md)** · Open **Find a book → System health** to follow approvals from other devices, reopen a search or see which service needs attention. The new history requires the [v10 Wizarrd integration](https://github.com/jetrocket1/pagewave/releases/tag/v10.7.0). This release also brings the v9.9 mobile performance improvements to GitHub.

**[v9.8.0 · Faster startup and browsing on Windows](https://github.com/jetrocket1/pagewave/releases/tag/v9.8.0)** · Pagewave prepares your library while the window starts, keeps covers in place as you narrow a search and saves progress in the background. An unchanged Audiobookshelf catalogue no longer rebuilds your shelf.

**[v9.7.1 · Faster closing on Windows](https://github.com/jetrocket1/pagewave/releases/tag/v9.7.1)** · Pagewave skips the final Audiobookshelf check when your position is already saved. If the server is unavailable, your latest position stays on the PC for the next sync.

**[v9.7.0 · Bookmarks, notes and DNF](https://github.com/jetrocket1/pagewave/releases/tag/v9.7.0)** · Save a moment on your phone and jump to it on Windows or Fire TV. Pi Companion syncs audio bookmarks, notes and did-not-finish status for the authorised Audiobookshelf account. EPUB excerpts and locations stay local. [Set up bookmark sync](docs/guide.md#bookmarks-across-devices).

**[v9.6.0 · Shared ratings](https://github.com/jetrocket1/pagewave/releases/tag/v9.6.0)** · Hover, slide or use your remote to rate in quarter stars. Sync through Pi Companion and choose which rating to keep when two devices disagree. [Set up ratings](docs/guide.md#ratings-across-devices).

**[v9.5.0 · Quarter-star ratings](https://github.com/jetrocket1/pagewave/releases/tag/v9.5.0)** · Give a book 4.25, 4.5 or 4.75 stars on Windows, iPhone Companion, Android and Fire TV. Six stars stays special. [How to rate books](docs/guide.md#ratings-series-and-statistics).

**[v9.4.0 · Download allowance](docs/wizarrd.md#download-allowance)** · See downloads left and the countdown to the next slot on Windows, iPhone Companion, Android and Fire TV. Windows shortcuts now point directly to the fox icon. [Get the apps and Wizarrd integration](https://github.com/jetrocket1/pagewave/releases/tag/v9.4.0).

**[v9.3.0 · The fox listens with you](https://github.com/jetrocket1/pagewave/releases/tag/v9.3.0)** · The wave in the book moves during playback and the fox dozes off on pause. Windows Settings floats over your library again. Windows and Companion can check Activity after a lost download confirmation without sending another approval.

**[v9.2.0 · Meet the listening fox](https://github.com/jetrocket1/pagewave/releases/tag/v9.2.0)** · Look for the fox with cream headphones and a sound wave in its book on Windows, Android, Fire TV and Companion. Your own profile picture still appears beside your name.

**[v9.1.0 · Review EPUBs on Windows](docs/wizarrd.md#review-an-epub)** · Save promising editions in **Discover → EPUBs**. Approve one download on your Pi, read a sample and check the contents before you approve the import. [Windows and Wizarrd downloads](https://github.com/jetrocket1/pagewave/releases/tag/v9.1.0).

**[v9.0.0 · A new Home for Windows](docs/guide.md#home)** · Resume your audiobook, browse your series and see personal picks. Open Discover to find books and the bell to check searches, downloads and imports. [Download v9.0.0](https://github.com/jetrocket1/pagewave/releases/tag/v9.0.0).

**[v8.1.0 · Search health](docs/wizarrd.md#search-health)** · See queue position, elapsed time and source responses in Find a book. Preview matches, keep listening and retry failed sources. [Download v8.1.0](https://github.com/jetrocket1/pagewave/releases/tag/v8.1.0).

**[v8.0.1 · Windows shared statistics](https://github.com/jetrocket1/pagewave/releases/tag/v8.0.1)** fixes a connection error when Windows sends listening statistics to Pi Companion.

**[v8.0.0 · Reading journey](docs/reading-journey.md)** · Explore your listening year with interactive charts, series forecasts, a timeline of covers and a reading universe. Compare new sessions across Windows, iPhone Companion, Android and Fire TV with optional local sharing on your Pi. [Download v8.0.0](https://github.com/jetrocket1/pagewave/releases/tag/v8.0.0).

[![A sample listening year with a daily heatmap, a 24-hour listening clock and weekday breakdown](docs/images/listening-patterns.png)](docs/reading-journey.md)

**[v7.26.0 · Intelligent Library](docs/intelligent-library.md)** · Open **My Library → Explore** on Windows to map your next series, see your Book DNA, compare editions, follow release dates, check your library or pin a smart collection. [Windows download](https://github.com/jetrocket1/pagewave/releases/tag/v7.26.0).

[![Series Universe with a side story, the current recording and a missing volume](docs/images/series-universe.png)](docs/intelligent-library.md)

**[v7.25.1 · Ebook editions and prices](docs/wizarrd.md#epub-discovery)** · Opt in to Internet Archive EPUB searches and Apple Books UK listings on your Pi. Review results and prices separately in Windows. [Windows and Wizarrd downloads](https://github.com/jetrocket1/pagewave/releases/tag/v7.25.1).

**[v7.25.0 · Automatic EPUB searches](docs/wizarrd.md#epub-discovery)** · Review possible reading companions under **Missing books → EPUBs** on Windows. The optional Wizarrd task checks your existing library and new transfers while your PC is off. [Windows and Pi downloads](https://github.com/jetrocket1/pagewave/releases/tag/v7.25.0).

**[v7.24.0 · Background imports](docs/wizarrd.md#background-imports-on-windows)** · Approve a recording in Activity and keep listening. Pagewave lets you know when the import finishes or needs attention. [Windows update](https://github.com/jetrocket1/pagewave/releases/tag/v7.24.0).

**[v7.23.0 · Full-screen listening](pi/README.md#full-screen-listening)** · Swipe up on the mini-player, down on the cover to minimise or sideways to move 15 seconds. [Pi update](https://github.com/jetrocket1/pagewave/releases/tag/v7.23.0).

**[v7.22.0 · Personalised Home](pi/README.md#personalised-home)** · Continue listening or find your next book from your own library. [Pi update](https://github.com/jetrocket1/pagewave/releases/tag/v7.22.0).

**[v7.21.0 · Browse while listening](pi/README.md#using-the-player)** · Pi Companion gets bottom navigation and a mini-player. Minimise a book to browse, search and check transfers while it plays. [Pi update](https://github.com/jetrocket1/pagewave/releases/tag/v7.21.0).

**[v7.20.0 · Search a whole series](docs/wizarrd.md#search-a-whole-series)** · Find missing volumes or start a new series from Windows, iPhone Companion, Android and Fire TV. Choose the recordings you want, check the combined size and approve them together. [Downloads and checksums](https://github.com/jetrocket1/pagewave/releases/tag/v7.20.0).

**[v7.19.1 · Keep me signed in](pi/README.md#keep-me-signed-in)** · On your own iPhone, tick **Keep me signed in** to reopen your library for up to 30 days, even after Pi restarts and Companion updates. [Download the Pi update and checksum](https://github.com/jetrocket1/pagewave/releases/tag/v7.19.1).

**[v7.19.0 · Companion player](pi/README.md#using-the-player)** · Larger playback buttons, separate chapter controls, a direct speed picker on phones and a clearer welcome screen for your library. Update the Windows host or [Pi Companion](pi/README.md#update-an-existing-pi) that serves your browser.

**[v7.18.0 · Continue into the next GraphicAudio part](docs/wizarrd.md#multipart-graphicaudio-books)** · Finish part 1 and the same player picks up part 2 from its saved position. Available on Windows, Android, Fire TV, browser Connect and iPhone Companion.

**[v7.17.0 · Multipart GraphicAudio books](docs/wizarrd.md#multipart-graphicaudio-books)** · The [optional Wizarrd add-on](https://github.com/jetrocket1/pagewave/releases/tag/v7.17.0) groups newly imported parts in Audiobookshelf. Preview the series and part number before you approve an import.

**[v7.16.0 · Recent searches](docs/wizarrd.md#recent-searches)** · Reopen Find a book to pick up where you left off. Repeat one of your last six searches or clear the history on this device.

**[v7.15.1 · Search reliability](docs/wizarrd.md#search-is-busy)** · Reopening a running search reuses it. Old results make room for new searches. On Windows you can drag to select text without accidentally closing the dialog.

**[v7.15.0 · Discover a new series](docs/wizarrd.md#find-a-book-or-series)** · Find individual volumes before you own any of the series. Search by series name to see matching titles in reading order. [Update the Wizarrd catalogue module](pi/wizarrd/README.md#upgrade-from-713-or-714) to enable this on all four apps.

**[v7.14.1 · Find a book shortcuts](docs/wizarrd.md#find-a-book-or-series)** · Search by title or author directly from your library on iPhone Companion or from Home and Library on Android and Fire TV. The existing shortcut in Missing books still works.

**[v7.14.0 · Shared finish dates](docs/guide.md#sync-finish-dates)** · Correct the date you finished an audiobook on Windows, iPhone Companion, Android or Fire TV. Use the same Audiobookshelf account across devices. Windows lets you review conflicting dates before changing either copy.

**[v7.13.0 · Compare editions in Find a book](docs/wizarrd.md#find-a-book-or-series)** · See covers, subtitles, listener ratings and genres alongside the narrator and running time on Windows, iPhone, Android and Fire TV. [Update the Wizarrd catalogue module](pi/wizarrd/README.md#upgrade-from-711-or-712) to enable artwork. Series recommendations now advance past finished numbered volumes. On Windows choose **Edit finish date** on a finished book to correct your profile’s reading journey without changing your listening position.

**[v7.12.0 · Missing books on Android and Fire TV](docs/wizarrd.md#on-android-and-fire-tv)** · Find a series volume or a standalone audiobook, follow its progress and review the import with your remote or phone. Install the [APK and Pi Companion together](https://github.com/jetrocket1/pagewave/releases/tag/v7.12.0). Your Windows PC can stay off.

**[v7.11.0 · Missing books on iPhone and standalone search](docs/wizarrd.md)** · Search for titles outside a series from Windows or iPhone. Review downloads and approve imports on your phone while the PC is off. [Set up the Pi integration](pi/README.md#missing-books) for one authorised account.

**[v7.10.1 · iPhone Companion sign-in](pi/README.md#update-an-existing-pi)** · Fixes Safari sign-in requests that could be refused before Audiobookshelf checked the password. [Download the Pi archive and checksum](https://github.com/jetrocket1/pagewave/releases/tag/v7.10.1).

**[v7.10.0 · Download controls](docs/guide.md#control-a-download)** · Pause, resume or cancel a download in **Missing books → Activity** on Windows. Cancelling keeps partial files on the server and prevents automatic retries. Requires the [updated Wizarrd tracker](pi/wizarrd/README.md#upgrade-from-79).

**[v7.9.0 · Live progress and import alerts](docs/guide.md#live-download-progress)** · Check transfer speed, progress and estimated time remaining under **Missing books → Activity**. Get an alert when a recording is ready for your review. Requires the updated [Wizarrd integration](pi/wizarrd/README.md).

**[v7.8.0 · Review imports in Pagewave](docs/guide.md#review-an-import)** · Open **Missing books → Activity** on Windows. Check the recording, warnings and destination before adding it to your Audiobookshelf library. Requires the updated [Wizarrd integration](pi/wizarrd/README.md).

<details>
<summary><strong>Earlier releases and feature highlights</strong></summary>

**[v7.7.0 · Search and approve downloads](docs/guide.md#missing-books)** · Search for a missing volume, compare recordings and approve one download in Pagewave for Windows. Requires the optional [Wizarrd server integration](pi/wizarrd/README.md).

**[v7.6.0 · Missing books on Windows](docs/guide.md#missing-books)** · See gaps in your series, upcoming releases and activity in **My Library → Series → Missing books**. Requires Audiobookshelf sync and an optional Wizarrd connection.

**[v7.5.1 · Audiobookshelf metadata on Windows](docs/guide.md#audiobookshelf)** · Keep titles, series order, cast and covers in step with your server. Open **Settings → Connections**, turn on **Use Audiobookshelf metadata** and choose **Back up and sync**. The option starts off so your existing edits stay intact until you choose to replace them.

**[v7.5.0 · Server dashboard](docs/automatic-downloads-plan.md#server-dashboard)** · Check Audiobookshelf, Pi Companion and Wizarrd from Windows, Android or Fire TV. See which service needs attention before reaching for the server.

**[v7.4.0 · Quieter players](docs/firetv.md#cinema-and-bedtime)** · See where your progress was saved without a repeating timestamp. On Windows, hover over the cloud beside your book to check Audiobookshelf sync. Android and Companion now have circular 15-second controls and a clearer chapter countdown. Install the [Pi update](pi/README.md) separately if your iPhone connects through the Pi.

**[v7.3.1 · Quieter sync on Fire TV](docs/firetv.md#cinema-and-bedtime)** · A small cloud with a gold tick beside Pagewave replaces the repeating Audiobookshelf save message. If a save fails, the player still tells you what to do.

**[v7.3.0 · Open book on Fire TV](docs/read-along.md#fire-tv)** · Read on two facing pages with a ribbon marker, a shaded fold and your choice of paper. Follow the narration across both pages or turn the spread with the remote.

**[v7.2.0 · Cinema on Fire TV](docs/firetv.md#fire-tv-navigation)** · Resume from Home, browse five covers at a time and see how long is left in the chapter. A warm gold outline follows the remote across the shelf.

**[v7.1.0 · Storage on Windows](docs/guide.md#storage)** · Open **Settings → Library & files → Storage** to see how much space your books and downloads use. Compare Audiobookshelf library sizes with free space on mapped drives. Connected Google Drive and Jellyfin accounts show usage too.

**[v6.7.0 · Audiobookshelf EPUB discovery](docs/read-along.md)** · Find companion EPUBs on mobile and TV. Open the server copy in the Windows reader.

**[v6.8.0 · Android reader](docs/read-along.md)** · Turn pages, change the type and paper, and take your EPUB offline alongside the audio.

**[v6.9.0 · Fire TV reading](docs/read-along.md)** · Choose a full page or short subtitle passages. Navigate with the remote and adjust the text from your sofa.

**[v7.0.0 · Pagewave Read Along](docs/read-along.md)** · Follow narration with automatic page turns and sync your reading position across Windows, Android and Fire TV.

**[v6.6.0 · Pagewave Companion for Raspberry Pi](pi/README.md)** · Play audiobooks on your iPhone with the PC switched off. The Pi hosts the player and Audiobookshelf syncs your place with Windows, Android and Fire TV. [Download the Pi service](https://github.com/jetrocket1/pagewave/releases/tag/v7.23.0).

**[v6.5.0 · Pagewave Companion](docs/connect.md)** · Add Pagewave to your iPhone Home Screen. Search your shared books, continue listening, change chapters or speed and skip 15 seconds in either direction.

**[v6.4.0 · Seamless handoff](docs/connect.md)** · Pause on one device and choose Continue here from Home on another. Pagewave highlights the latest unfinished book from the last seven days.

**[v6.3.0 · Pagewave Wrapped](docs/personal.md)** · Revisit your listening year or month with a journal, your most listened-to authors, narrators and series, favourite days and hours, and longest session.

**[v6.2.0 · Reading personalities and book finales](docs/personal.md)** · Collect six reading personalities in your Passport on Windows, Android and Fire TV. Finish a book to rate it or discover the next volume.

**[v6.1.0 · Listening routines](docs/personal.md)** · Find a listening session that fits a spare ten minutes or a free hour. On Windows, choose Time to listen on Home. On Android and Fire TV select Find a listen.

**[v6.0.0 · A cinematic Home for TV and phone](docs/personal.md)** · Start on a cover-inspired Home screen with your most recent unfinished listen, a reading progress bar and a shortcut to your full library.

**[v5.9.0 · Atmosphere and series settings](docs/personal.md)** · Give Home a changing daylight palette, seasonal colours, a cover tint, an illustrated landscape or your own photo. Choose evening dimming in Customise Home or Personalise.

**[v5.8.0 · A more personal welcome](docs/personal.md)** · Choose a nickname and a Cosy, Adventurous, Playful or Minimal personality. Your greeting changes with the time of day.

**New in v5.7.1** · The player finds chapters faster in long books. Phones and Fire TV reuse recent covers and encrypt saved PC pairings. [See how Connect handles shelf access](docs/connect.md#sharing-changes).

**Android sign-in and artwork** · [Stay signed in on Android and Fire TV](docs/firetv.md#stay-signed-in-on-android-and-fire-tv). Open Pagewave straight into your Audiobookshelf or Jellyfin library. Audiobookshelf covers now follow your books across Windows, Android, Fire TV and the paired browser player.

**M4B playback fix** · Pagewave can now stream audiobooks with a malformed AAC header that caused some Fire TVs to report “Cannot play this file”. Your original recording stays untouched.

**[One Audiobookshelf library across Windows, Android and Fire TV](docs/guide.md#audiobookshelf)** lets you pause on one device and continue on another. Preview your matches on Windows before you switch. Keep your local notes and shelves, choose between conflicting positions and listen offline.

[![Reviewing a match before switching to Audiobookshelf](docs/images/abs-migration.png)](docs/guide.md#audiobookshelf)

**[Seven new listening environments](docs/guide.md#listening-environments-and-focus-mode)** take you from a moonlit wolf pack to the rings of a distant planet. Preview the artwork, change its colour and motion, and give each audiobook its own setting.

**[Illustrated profiles in your browser](docs/connect.md#choose-listeners)** bring the same eight avatars and personal photos to Pagewave Connect. Select the portrait above your books to switch listeners. The mint check marks the active listener while the gold outline follows the remote.

**[Illustrated profiles on Android and Fire TV](docs/firetv.md#connect-profiles)** bring your Windows avatar or photo to the big screen and your phone. Tap your portrait on a phone or choose **Settings → Switch profile** on Fire TV to change listeners.

**[New profile artwork](docs/guide.md#listener-profiles)** gives you eight illustrated avatars, a live photo preview and a check mark beside the active listener. Your avatar stays visible when you collapse the sidebar.

**[Connect profiles](docs/connect.md#choose-listeners)** let each listener pick up where they left off across Windows, a browser, Android and Fire TV. Choose who can use each device when you pair it.

**[Family listening](docs/guide.md#family-listening)** adds child profiles, optional daily listening limits and temporary guest sessions.

**[Profile PINs and access](docs/guide.md#profile-pins-and-access)** let the owner choose which books to share. Add a photo and lock a profile with a PIN.

**[Listener profiles](docs/guide.md#listener-profiles)** share one Windows library while each person keeps their own place, ratings, bookmarks and shelves. Select your avatar in the sidebar to get started.

**[Pagewave 5.0 navigation](docs/guide.md#navigation-presets)** gives you Simple, Balanced and Power user layouts, each with its own shortcuts. Switch under **Settings → Personalisation → Navigation**. Your existing custom sidebar stays available as Original layout.

[![Home and pinned shortcuts in Pagewave for Windows](docs/images/navigation.png)](docs/guide.md#navigation-presets)

**Ctrl+K** opens [Find anything](docs/guide.md#find-anything). Search books, notes, actions and settings. Choose **Pin to sidebar** to keep a favourite tool within reach.

Choose what appears on [Home](docs/guide.md#home), combine [library filters](docs/guide.md#find-your-way-around) or pin two shortcuts to the [bottom player](docs/guide.md#player-tools).

**[Listening environments and focus mode](docs/guide.md#listening-environments-and-focus-mode)** bring 11 backgrounds to the Windows player. Open the mountains icon in the expanded player. Focus mode keeps your place and captions visible as the controls fade.

[![A ringed planet above the horizon in Pagewave focus mode](docs/images/scene-orbit.png)](docs/guide.md#listening-environments-and-focus-mode)

**[Live captions](docs/guide.md#live-captions)** follow your attached EPUB in the expanded player. Select **CC** to highlight the current word, look up a character or revisit recent passages with **What did I miss?**

**[Narrator Studio](docs/guide.md#narrator-studio)** lets you adjust five equaliser bands, enhance speech and even out volume. Save a different sound for each narrator.

Click the **up arrow** beside the current book to [expand the player](docs/guide.md#expanded-player). Local and downloaded books now show an [interactive waveform](docs/guide.md#waveform-and-fine-seeking). Click the magnifier to zoom in around your place, or **Shift+click** a timeline to jump to the start of a chapter. Press **Ctrl+J** to search chapters and bookmarks or jump to a time such as `1:23:45`.

[![Expanded player with a cover-inspired background, whole-book progress and an audio waveform](docs/images/expanded.png)](docs/guide.md#expanded-player)

</details>

## Pick up where you left off

| Where your books live | How to listen | Where your place is saved |
| --- | --- | --- |
| **Windows PC** | Share one shelf or all local books with [Pagewave Connect](docs/connect.md). Pair your phone, Fire TV or TV browser with a six-digit code. | On the PC. The Android app also lets you add bookmarks, notes and ratings. |
| **Audiobookshelf** | On Windows choose **Settings → Connections → Audiobookshelf → Connect → Preview migration**. Sign in directly to the same account on Android and Fire TV. | Position and completion sync with your server. Resolve independent edits before overwriting either copy. |
| **Jellyfin** | [Sign in directly](docs/firetv.md#listen) on a phone or Fire TV with the server address and your account. Your PC can stay off. | On that device for that account. Direct playback does not update progress on the server. |
| **Google Drive** | Add a synced folder or [connect Drive on Windows](docs/guide.md#google-drive). Download the book to your PC before sharing it. | In your Windows library. |

**Try a handoff with an owner-only pairing.** Open **Settings → Pagewave Connect** on Windows, choose a shelf and start sharing. Pair the Android app and leave it on the library screen. Pause the book on Windows and choose **Send book** beside the device. To switch back, open **Book tools → Continue on PC**.

[![Fire TV player with a large book cover, chapter countdown and gold Play button](docs/images/tv-player.png)](docs/firetv.md#cinema-and-bedtime)

Sharing is off by default. Use Connect only on a trusted home network. It uses unencrypted HTTP. Keep the PC awake while streaming and never expose the sharing port to the internet.

After listening offline on a phone, reopen the same shared library and refresh. If both devices moved on, Pagewave [keeps both positions](docs/firetv.md#offline-listening-on-a-phone).

## Read along on Windows

Open a book, choose **Attach EPUB** and switch on **Follow audio**. Pagewave highlights words and turns pages with the narration. If the text drifts, click the paragraph you hear and choose **Sync here**. Pagewave remembers the correction. [How timing works](docs/guide.md#follow-the-narrator).

| Follow the narration | Remember who’s who |
| --- | --- |
| [![Dark EPUB reader with the current passage highlighted](docs/images/reader.png)](docs/guide.md#read-along-with-an-epub) | [![Earlier passages mentioning Elin, ending at the selection](docs/images/name-finder.png)](docs/guide.md#name-finder) |
| Select a line and press **Ctrl+B** to keep the passage and audio time together. Find it later in [Reading desk](docs/guide.md#reading-desk). | Highlight a name to see earlier mentions. The [Character Codex](docs/guide.md#character-codex) lets you map relationships and revisit earlier volumes you’ve finished. |

Returning after a break? **Previously in this book** brings back short extracts from pages you’ve already read. [See how recaps work](docs/guide.md#previously-in-this-book).

## Make the library yours

[![Reading journey with goals, monthly listening and finished books](docs/images/stats.png)](docs/guide.md#reading-journey)

Set annual goals, explore your listening calendar and earn [passport stamps](docs/guide.md#reading-passport).

- **Choosing your next book?** Stack a series in reading order, spot missing volumes or let [Mystery pick](docs/guide.md#smart-shelves-and-discovery) choose from your collection.
- **Finishing by the weekend?** [Plan a finish](docs/guide.md#plan-a-finish) calculates how much to listen to each day at your speed.
- **Listening at bedtime?** [Plan a session](docs/guide.md#plan-a-session) around a chapter break. Use **Find my place** the next morning.

<details>
<summary><strong>More screenshots from the Windows app</strong></summary>

| [True black](docs/guide.md#customise-pagewave) | [Full-screen player](docs/guide.md#expanded-player) |
| --- | --- |
| ![True black library](docs/images/true-black.png) | ![Full-screen player with cover colours](docs/images/immersive.png) |
| [**Listening plan**](docs/guide.md#plan-a-finish) | [**Quote cards**](docs/guide.md#make-a-quote-card) |
| ![Listening schedule for the coming week](docs/images/planner.png) | ![A passage ready to export as a PNG](docs/images/quote-card.png) |

</details>

*Screenshots use sample books and fictional listening history. Android screens were captured in an emulator.*

## Support and updates

[All guides](docs/README.md) · [Back up your library](docs/guide.md#storage-and-backups) · [Troubleshoot pairing](docs/connect.md#if-it-wont-connect) · [Browse releases](https://github.com/jetrocket1/pagewave/releases)

This is Pagewave’s public home for installers, guides and release notes. Development moved to a private repository after [v12.2.0](https://github.com/jetrocket1/pagewave/releases/tag/v12.2.0). Previous releases and their source history remain available. For a current installation, choose the named Pagewave package for your device under **Assets**. GitHub’s automatic source archives reflect the public repository.

[Report a problem or suggest a feature](https://github.com/jetrocket1/pagewave/issues). For a bug, include the Pagewave version, device, operating system, file format or service and the steps to reproduce it. Leave out pairing codes, addresses, private paths, credentials and book files.
