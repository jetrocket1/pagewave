# Podcasts in Pagewave

**Library → Podcasts** opens the same shelf on Windows, Android, Fire TV and Companion. The owner manages shows, RSS feeds, downloads and retention at home.

## Share with friends

On the home network, sign into Companion as the owner with **Keep me signed in** selected. In **Library → Podcasts → My shows**, choose **Share podcasts with friends** and confirm. This shares all current and future downloaded episodes. Use **Stop sharing podcasts** in the same place to turn it off. New installations start private.

Friends use their usual Pagewave Server login and open **Library → Podcasts**. They can stream episodes and keep their own progress, preferences, queue, favourites and notes. The owner manages feeds and downloads to the server. Friends can save shared episodes on a personal device when the host enables [offline reading and podcasts](../pi/README.md#pagewave-offline). Normal device and stream limits still apply. Accounts restricted to a selection of books do not receive podcast access. Comics stay private.

### Stream while the owner is signed out

Companion 19.2.1 can use a dedicated read-only Audiobookshelf account. First enable sharing as described above. While the owner is signed in at home, run this once as the Pi user that runs Companion.

```sh
touch ~/.config/pagewave-companion/setup-podcast-reader
```

Allow up to five minutes for setup. When the marker disappears, a `pw_pod_` account should appear in Audiobookshelf with access only to **Pagewave Podcasts**. Keep its private `podcast-reader.json` file in the same configuration directory, readable only by the service user. The encrypted server settings backup includes it. Never send this file to listeners or invite the account. If the marker remains, check that the owner has an active home session and no other listener has direct access to this library.

Friends can now stream after owner sign-out or a Companion restart. Each uses their own Pagewave login and keeps separate listening progress. **Stop sharing podcasts** still withdraws access. Without this optional setup, sharing continues to depend on an active home owner session. Podcast playback stays out of Listening now.

## Home and Library in v16.1

Open **Library** and choose **Podcasts** beside **Audiobooks**. Select a show to see its episodes. Select an episode’s play button to start immediately. For notes and queue actions, choose **Notes & options** on Windows or Companion, or **Options** on Android or Fire TV.

Once you have an unfinished episode, **Home** offers a shortcut to resume it alongside your audiobook. On Windows, select the artwork or title in the bottom player to return to the show. On Windows and Companion you can browse Audiobooks while your episode keeps playing. On Android and Fire TV, returning to Audiobooks saves your place and closes the podcast player.

## Companion player and covers

Home puts the latest unfinished podcast alongside your audiobook or directly below it. In Companion, **Library → Audiobooks** shows the current book above the tabs and **Library → Podcasts** shows the current episode. With nothing to resume in that category, the space closes up. Choose **Resume** with the broadcast icon for the episode or **Resume** with headphones for the audiobook.

Starting an episode opens the full player. Use the timeline, skip buttons, speed control and notes just as you would for a book. **Open show** returns to its episodes. Choose **Minimise** or the down arrow to browse and tap the mini-player title to expand it again. On Android and Fire TV, Back minimises the player first. Leaving Podcasts for Audiobooks on those devices stops the episode. **Stop** keeps your place.

Pagewave asks Audiobookshelf to save the show artwork when you add a public RSS feed with a usable HTTPS image. To fill a missing cover at home, open **Library → Podcasts → My shows**, select your show and tap **Get cover from RSS**. This leaves the episodes alone. Shows without artwork display initials.

## Set up at home

1. Install the [Companion package](../pi/README.md#install) and update your [Windows or Android app](../README.md). Use the existing home Companion owner configuration and sign in as the Audiobookshelf root user. The server needs a separate writable directory mounted at `/podcasts`. Keep it outside audiobook directories.
2. Check every other Audiobookshelf account, including service accounts. Give them access only to their intended libraries. Blanket access to all libraries blocks podcast setup. Keep these permissions restricted when adding users outside Pagewave.
3. On Companion, open **Library → Podcasts → Set up Podcasts**. This creates **Pagewave Podcasts** in Audiobookshelf. If the library is already present, open My shows. No shows are added automatically.
4. Choose **Discover**, type a show name or paste a trusted public HTTPS RSS address, then preview and add the show. Searches use the UK directory through Audiobookshelf. The feed publisher receives requests from your server. Keep private feed credentials out of search.
5. Open the show and choose **Available episodes → Download to Pi**. Refresh after the server finishes. Only downloaded episodes play. If the request remains unconfirmed, check Audiobookshelf’s downloads and the publisher’s availability before trying again.

For Windows, connect the owner profile to the same Audiobookshelf account and enable the Companion connection for shared statistics or ratings. On Android and Fire TV, allow the home Companion connection through Missing books or shared statistics. Open **Library** to find the Podcasts shortcut. Linked owner devices can also play away from home through [Pagewave Server](friends.md). Manage feeds at home.

## Make it yours

- **Show preferences** include speed, volume, intro and outro skips, new episode alerts, follow status, Daily Mix eligibility and oldest-first order. Use oldest first for serials. Alerts appear in the app when the podcast shelf refreshes.
- **Auto-download new** enables Audiobookshelf’s schedule for future releases on that show. Leave it off for manual downloads. Unfollowing a show changes your personal list. To stop server downloads, also turn off automatic downloads.
- **Up next** is your listening order. Choose Play next or Add to queue on an episode. Refresh on another device to pick up the queue. Pause and allow progress to save before switching devices.
- **Save** marks an episode as a favourite. **Save offline** stores a device copy. In Companion use your remembered HTTPS session, then confirm Download. Removing a device copy leaves the server copy alone.
- **Note** records a private note at the current position. Find it under episode options. Podcast minutes stay separate from book goals.
- **Daily Mix** picks an unplayed episode from each eligible show. Choose your time budget, change the order and skip suggestions. The remaining time can go to your current audiobook. Stop or pause playback whenever you wish.
- **Insights** or **Listening & storage** shows listening time, server usage and estimated dates for regular shows.

## Keep the newest seven

This optional host setting permanently removes older downloads from each Pagewave-managed show in **Pagewave Podcasts**. The seven newest downloaded episodes are kept by publication date, regardless of age. Where a date is missing, Pagewave uses the date added. With 26.7, an older episode stays if a listener saved it, queued it or started listening without finishing. A show can have more than seven episodes. This does not enable automatic downloads, grant friends access, or remove offline copies on other devices.

Before enabling it, open **Pagewave Admin → Library → Podcasts → Insights → Review cleanup** at home. The preview shows how many older episodes qualify, how many are protected and the estimated space. A missing size makes that estimate a lower bound. The preview keeps individual activity private.

Back up any files you want to keep. With Companion 26.7 installed, run the following as the service user on a server already configured for podcast storage.

```sh
printf '7\n' > ~/.config/pagewave-companion/podcast-keep-latest
```

Keep the home owner signed in. Every five minutes Companion checks managed shows. It clears Audiobookshelf’s automatic episode limit and confirms the change before doing its own cleanup. Let it complete the first check before downloading more episodes on an upgraded show. Active downloads or missing progress data can delay cleanup. Once the shelf is full, the download picker hides episodes older than the seventh newest.

Choose **Review cleanup → Pause cleanup** to stop automatic removal. To resume, review the latest numbers and confirm **Resume cleanup**. To disable the policy on the host, remove the `podcast-keep-latest` file and check that each managed show has no automatic limit in Audiobookshelf. Deleted server files cannot be restored from this screen.

## If the shelf is missing

Check that the owner is signed in, the Pi is running version 16 or later and the device can reach Companion. At home, check account permissions in Audiobookshelf. A new owner link is only needed for a remote device that has not already been linked. Episodes are separate from audiobook series, Wizarrd and Smart Inbox.
