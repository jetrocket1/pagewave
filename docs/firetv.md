# Pagewave for Android phones and Fire TV

Open **Statistics** on Home or in the Fire TV navigation bar. With a supported Pagewave account, see [My statistics](reading-journey.md#my-statistics-on-the-server) for private recaps, chapter coverage and sharing choices. For a local profile, Statistics opens the device report. Connected accounts can reach the local report through **My passport** in Settings.

Choose **Search series** in Missing books or Find a book. On Fire TV use the centre button to choose a recording, then move down to **Review** to check the selection and combined size. [Series and download guide](wizarrd.md#search-a-whole-series)

[Overview](../README.md) · [Latest APK](https://github.com/jetrocket1/pagewave/releases/tag/v26.14.0) · [Update from Pagewave](#update-from-pagewave) · [Pair with Windows](connect.md) · [Direct sign-in](#listen)

The same APK runs on phones and Android-based Fire TV devices. Phones use a touch layout with offline downloads. Fire TV uses a landscape player with remote controls. The screenshots below show a sample book in the Android emulator.

<p align="center">
  <img src="images/tv-player.png" alt="Fire TV player with chapter countdown and 15-second skip buttons" width="74%">
  <img src="images/android-player.png" alt="Phone player with chapter controls and a cloud tick beside Pagewave" width="23.4%">
</p>

## Fire TV navigation

When signed in directly to Audiobookshelf, select a completed book and choose **Edit finish date**. On TV use up and down to select a field and left and right to adjust it, then choose **Save date**. Android phones use the calendar picker. [See how finish dates sync](guide.md#sync-finish-dates).

**Home** opens with your current book. Select **Resume** to pick up where you left off, or move down to browse other books. If Pagewave finds the next volume in your series, it appears first in the row.

![Home showing the current book, its remaining time and four more titles](images/tv-home.png)

**Library** shows five covers at a time. Move left and right to see the author and listening time for each book. Choose **In progress** to narrow the list. When you return from the player, Pagewave finds your book again even if the shelf has changed order.

![Library showing the selected cover outlined in gold](images/tv-library.png)

**Find a book** and **[Missing books](wizarrd.md#on-android-and-fire-tv)** appear at the top of Home and Library when signed in directly to a private IPv4 Audiobookshelf address over HTTP on port 13378. Select **Find a book** to search by title, author or series. You can start with any volume even when your library has none of the series. Press Back from the search form to return to the same shortcut. **Activity** tracks server downloads and imports.

**Downloads** opens offline books for your current connection. **Open downloads** on the welcome screen covers direct and PC copies. For Pagewave Server, use the same saved listener connection. See the [trip and handoff guide](reading-across-devices.md).

Use **Settings** to personalise this device or disconnect. To switch between shared profiles, choose the profile control on Home or select your name on the shelf. **Switch profile** appears in Settings when the current screen has no profile control. Look for **Refresh library** on the shelf or in Settings.

## TBR and Favourites

With a connected Pagewave account, open **Library → My lists** to see your **TBR** (to be read) and **Favourites**. On Fire TV, move down from an individual cover to the book icon, then down again to the heart. On a phone, tap either icon. A tick in the book means the title is on your TBR. A filled heart marks a favourite. Select the same icon again to remove it.

The player and **Find a book** have the same controls. Saving a search result leaves requests and downloads up to you. If a title isn’t available yet, it appears under **Not in library** until Pagewave can match it to one audiobook in your library.

## Read along with an EPUB

Sign in directly to Audiobookshelf and choose a book with a primary EPUB. Choose **Read**, **Listen** or **Read and listen**. Manual page turns pause automatic following without pausing playback. Select **Follow** to rejoin the narration. On TV, the EPUB opens as a two-page book. Choose **Style** for a single page or **Subtitles** for a short passage.

For direct downloads, Pagewave also tries to save the primary EPUB. Check **Offline files → Plan a trip** to confirm which files are ready. [Setup, controls and reading progress](read-along.md).

## Server dashboard

If you signed in directly to Audiobookshelf using a private IPv4 address over HTTP on port 13378, choose **Settings → Server dashboard** on Fire TV or **Personalise → Server dashboard** on Android. Select **Check again** to refresh. The [dashboard guide](automatic-downloads-plan.md#server-dashboard) explains each result and the supported network setup.

## Connect profiles

Version 5.7.1 moves existing PC pairings into encrypted device storage on launch. If the device cannot open a saved pairing, use a fresh code from Windows. When you return from the player, recently checked artwork is reused for up to five minutes. Choose **Refresh** to check for changes immediately.

<p align="center">
  <img src="images/fire-profile-picker.png" alt="TV picker showing the current listener and remote focus on another profile" width="74%">
  <img src="images/android-profile-picker.png" alt="Phone picker with four illustrated profiles and a check beside River" width="21%">
</p>

Install the latest Windows and Android builds. [Choose listeners on Windows](connect.md#choose-listeners) before pairing. Existing authorised profiles keep their access. To add or remove listeners for a device, forget the device on Windows and issue a new code.

With multiple listeners, **Who’s listening?** shows the profiles shared with this device. Tap a portrait on a phone or use the remote’s arrows and centre button on a TV. To switch later, choose **Switch profile** on Home or select your name on the shelf. The check mark identifies the active listener. Back returns to that listener’s shelf. A single listener opens directly.

Choose illustrations or upload a photo on Windows. Reopen the Android app to see changes. On older PCs, the app uses a default illustration. Connect shares a cropped photo thumbnail with authorised apps over unencrypted local HTTP. Use a built-in illustration if you prefer to keep personal photos off the network. Direct Jellyfin and Audiobookshelf sign-ins still use the server account.

When you open Downloads from a connected listener’s shelf, the phone filters them to that shelf. Downloads opened from the connection screen remain available device-wide, including after access is revoked. Use a trusted phone. Return to the same profile to sync offline progress.

## Request a shared audiobook

In v26.2.0, open **Home → Find a book** on a connected Pagewave account. For direct Audiobookshelf access at home, use **Settings → Link Companion** first. Search by title or author. The first option lets Pagewave choose a complete recording. To request a particular voice, filter by narrator first. **Add to library** submits a shared audiobook when your host has enabled it. Open **My requests** to check the stage, download percentage when available and any review message. On Fire TV, use the direction pad to highlight a request and the centre button to open it. [Learn about requests and offline copies](discover.md#shared-audiobook-requests).

On v26.2.1 and later, open **My requests** and select a stalled book to see the action your server offers. Press the centre button on Fire TV or tap the row on a phone. Choose **Keep request** to go back without changing anything. [Manage a stalled request](discover.md#manage-a-stalled-request).

## Update from Pagewave

Install v26.0.1 or later over your existing app once using the [phone](#install-on-a-phone) or [Fire TV](#fire-tv) instructions. Keep Pagewave installed to retain downloads, profiles and progress.

1. Open **Settings → App updates** or select **Updates** on the connection screen before signing in. A gold dot marks an available update. Choose **Check now** to check manually.
2. Choose **Download update**. Pagewave downloads the APK to private temporary storage and verifies its size, SHA-256 checksum, package name, version and signing certificate.
3. If asked, select **Open settings** and allow installs from Pagewave. Return to Pagewave. On some Fire TV devices the option is under **My Fire TV → Developer Options → Install unknown apps**. A managed device may block installation.
4. Select **Install update**, confirm on the device’s own screen, then reopen Pagewave. You can switch the install permission off again. Cancelling keeps your existing version.

**Check daily** checks the official GitHub releases when you open or return to Pagewave, at most once per day. This setting applies to the whole device. The check sends no library logins or listening history. Downloads and installations each need your confirmation. A Pagewave server connection is unnecessary.

## Install on a phone

On Android 7.1 or later, open the [Android and Fire TV release](https://github.com/jetrocket1/pagewave/releases/tag/v26.14.0) and download the file ending in `-Android.apk`. Open the file and follow the installer. If prompted, allow installation from that source just for this install, then turn the permission off again.

Choose your PC, Jellyfin or Audiobookshelf. The **Listen** section below covers pairing and direct sign-in. Tap a cover to play. Tap the timeline to seek, use **Library** to stop, or leave the player open to listen with the screen locked.

## Audiobookshelf handoff

Direct connections load covers from Audiobookshelf. After changing one on your server, choose **Refresh** and bring the book into view. The updated cover is also saved with any downloaded copy. If the server cannot supply a usable image, Pagewave keeps the last good cover. When paired with Windows, the phone, TV and browser show the Windows cover, including any artwork you chose yourself.

1. [Migrate the Windows library](guide.md#audiobookshelf) first if it contains your existing positions. Install the APK over the previous version so your device retains its local progress and downloads.
2. Select **Audiobookshelf** on the phone or TV connection screen. Sign in to the same server and account. The app remembers the server and username for the next sign-in. Select **Disconnect** to return to choosing a source.
3. With a connected Companion, open the same recording on the other device. Choose **Continue on… → Receive here** on the paused receiver, choose that device on the sender and confirm **Accept and play** on the receiver. For manual switching, pause the first player, then refresh the second device and reopen the book.
4. If both saved positions changed, use the preview buttons to compare them. Choose **Use Device**, **Use Download** or **Use Server**. **Later** keeps both. Choose a book again to reopen its pending choice.
5. On Fire TV, choose **Download** in the direct player, then open **Downloads** from the connection screen or library. Return to the same server account to sync afterwards. Anyone on the device can access downloads from the connection screen, even after sign-out. Removing a download discards any position still waiting to sync.

## Offline listening on a phone

For Pagewave Server on Android or Fire TV, see [Pagewave Offline](../pi/README.md#pagewave-offline). Shared downloads are tied to the saved listener connection. The following instructions cover direct and PC connections.

1. Open a book and tap **Download**. Confirm and keep Pagewave open. Downloads use the original audio files, which can be large. Wait until the book appears in **Downloads**.
2. Open **Downloads** from the connection screen or library, even when the PC is off. Tap **Plan trip** to check listening time, storage and missing chapters. For a single book, open it and tap **Offline files**. **Remove** also discards any unsynced position.
3. Return to the same online library and refresh to sync your position. If the PC and phone both moved, Pagewave keeps both positions. To choose the phone's position, note its time and seek there on the PC. Once you have the position you want online, remove and download again to reset the offline copy.

Direct and PC downloads stay in private app storage until removed or the app is uninstalled. Anyone using the phone can play these copies after a server logout or PC disconnect. Shared Pagewave Server copies require the saved listener connection. Offline listening does not send minutes or notes to the PC. Direct Audiobookshelf downloads on phones and Fire TV sync position and finished status when you return to the same online account. Preview both places if they changed. Use **Later** to keep both. Direct Jellyfin progress stays on the device.

## Fire TV

Use an Android-based Fire TV running Fire OS 6, 7 or 8 on the same home network as your Windows PC. The Samsung TV on its own cannot run this APK. If you have a Fire TV Stick, select its HDMI input. Vega OS models use a different app format.

Check the model at https://developer.amazon.com/docs/device-specs/identify-fire-tv-devices

### Install from a PC

1. On the Fire TV, open Settings > My Fire TV > About. Check the model and software version. Under Network, note the Fire TV IP address.
2. Return to My Fire TV > Developer Options and enable ADB Debugging. If Developer Options is hidden, open About, select the device name seven times, then press Back.
3. Download the APK from the Pagewave GitHub release. Use Google's Android platform tools to run `adb connect TV_IP:5555`, authorise the connection on the TV, then run `adb -s TV_IP:5555 install -r Pagewave.apk` from the download folder. Substitute the TV address and actual APK filename. If you have the Windows helper, double-click Install on Fire TV.cmd instead and enter the TV IP address.
4. Accept the debugging prompt on the TV for this PC. Confirm the model shown on the PC and press Y to install and launch. Turn off ADB Debugging when finished. It isn't needed for playback.

The helper uses ADB on port 5555, checks the device and installs Pagewave.apk with existing app data preserved. It never uninstalls an app. If prompted to allow an installation, verify the device and filename. If installation fails, check that both devices are on the same network, without guest isolation, and try again.

Amazon's instructions are at https://developer.amazon.com/docs/fire-tv/connecting-adb-to-device and https://developer.amazon.com/docs/fire-tv/installing-and-running-your-app

## Cinema and bedtime

On Android and Fire TV, a tick beside Pagewave confirms the last successful position save. A cloud means Audiobookshelf, a monitor means the paired PC and a circle means this device. If a save fails, the tick disappears and the player shows what to do next. The next chapter button dims at the last chapter.

Open a book to see a softly lit background based on its cover. Cycle Ambience for rain, surf, a hearth or forest. Your choice sticks to the book. Voice boosts the narration frequencies on devices with an equaliser. Bedtime fades the picture to black, starts a 30-minute timer if needed and fades the volume during the last minute. Press a remote key to see the controls again. Cancel the timer to leave bedtime mode.

## Pagewave Server

Open your invitation link on a phone and sign in once. Choose **Pagewave Server** on the device’s source screen and enter the invitation domain. Use your username and password or open **Friends → Devices** on your phone to generate an eight-digit code. The code works once for five minutes. See [native server connections](friends.md#connect-in-the-app).

## Listen

On your home network, choose **Settings → Home services** for service checks, search sources, download cleanup, Friends and device linking. Connect directly to Audiobookshelf as the [configured owner](../pi/README.md#owner-settings).

For an owner connection away from home, [link your device once](friends.md#listen-as-the-owner-away-from-home). Enter the same server, username and password to renew an expired session. To search for free EPUBs, use the home Audiobookshelf connection and choose **Find a book → EPUBs**.

For standalone streaming, choose **Jellyfin** or **Audiobookshelf** on the TV welcome screen or the phone pairing screen. Enter your server URL, username and password. Use HTTPS where available. HTTP sends credentials in clear text and is restricted to private IPv4 addresses with explicit confirmation. Use an account that supports password sign-in. Jellyfin positions stay on this device. Audiobookshelf positions and finished status sync with the signed-in account. Servers must support byte ranges and a compatible audio codec.

### Stay signed in on Android and Fire TV

Sign in once to Audiobookshelf or Jellyfin with **Keep me signed in on this phone** or **Keep me signed in on this TV** checked. Pagewave encrypts the session on this device and never saves your password. The next launch opens your library automatically. Existing saved Fire TV sessions carry over from v5.6.3. Anyone using the device can access the saved account. On shared devices, clear the checkbox when signing in or select **Disconnect** before handing over the device.

If your network or server is down, choose **Try again** when it comes back. Pagewave renews Audiobookshelf sessions when the server permits it. If the server ends your session, sign in again. Select **Disconnect** to forget the saved session and switch servers. This keeps your listening positions and any downloads on the device.

With a direct Audiobookshelf or Jellyfin connection, select **Rate** on Android or **Book tools → Rate book** on Fire TV with Pagewave Companion in the player. On Android, tap or slide across the stars. On Fire TV, use left and right to move in quarters and press Select to save. To remove your score, choose **Clear** and **Save**.

For Audiobookshelf, sign in to the same account as Pagewave Companion v9.6 or later. If you already connected Missing books or shared statistics on this server, the app uses that trusted connection. Otherwise choose **Sync ratings** on the first rating prompt. Use this only on trusted home Wi-Fi. The app shares the account token with Companion over local HTTP. Leave the library or player open for an automatic refresh. If scores disagree, open the rating control and choose this device or the server. Jellyfin ratings stay on this device. Six stars is reserved for exceptional books.

With a direct Audiobookshelf connection, open **Notes** on Android or **Book tools** on Fire TV for [shared bookmarks, notes and DNF](guide.md#bookmarks-across-devices). Choose **Connect** if prompted. An existing trusted Companion connection works too. Choose a timestamp to jump, edit a note or delete the bookmark on all connected devices.

With a PC library, **Book tools → Rating** saves quarter stars to the selected Windows profile. Book tools also saves bookmarks with notes, lists earlier bookmarks and hands a book back to your PC. Use Send book on the PC to switch to a paired device while the receiving app is open and paused. Refresh the shelf when switching manually.

For listening through the PC, follow these steps.

1. Install Pagewave for Windows and open it.
2. Open Settings > Pagewave Connect. Select the Wi-Fi or Ethernet address for your home network and choose a shelf. Select Start sharing. Use a trusted home network only. Audio, session data and pairing are sent over unencrypted HTTP. Never forward port 46327 to the internet.
3. In the TV app, choose **Pair with PC** and enter the PC address shown in Pagewave, including dots. Omit http:// and the port. Select Continue and enter the six-digit code. Select Pair. If the code expires, choose New code on the PC.
4. Leave Pagewave running and the PC awake. Hide in tray keeps the connection running. Confirm the automatically detected PC address or type it manually. The TV remembers its session for up to 12 hours. Select Remember on the PC for continuing access to this shelf while sharing is on. Select Forget to revoke it.

On Fire TV, use the direction ring to move, Select to open a book or activate a button, and Back to return to the shelf. Play/Pause and Rewind/Fast-forward control playback. Prev and Next jump chapters. Speed cycles from 0.5× to 2×. The sleep timer cycles through 15, 30, 45 and 60 minutes and off. Leaving the player cancels the timer. Leaving the TV app pauses playback.

Pause before changing devices. Wait for Saved on PC, then select Refresh on the other device after listening elsewhere. The paired app sends position, completion and listening time to the PC while connected. Speed changes are local to this playback session.

When sharing through the PC, first download any Jellyfin, Audiobookshelf or Google Drive books in Pagewave on Windows. Streaming-only titles are excluded. The PC serves the original audio without converting it. Try an MP3 first if a book doesn't play.
