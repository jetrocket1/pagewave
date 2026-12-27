# Pagewave Friends

[Listen together](listen-together.md) covers recurring listening groups, shared bookmarks, planned breaks, catch-up playback and chapter discussions.

Hosts can enable [podcast streaming](podcasts.md#share-with-friends) and [set it up to work while signed out](podcasts.md#stream-while-the-owner-is-signed-out). Open **Library → Podcasts** for downloaded episodes. Only the owner can manage shows and downloads.

Invite a few people to listen to titles you have permission to share. Windows, Android and Fire TV stream the shared library directly in their native players. The Friends website handles invitations, requests, shared shelves, social activity and clubs. Safari can add it to the iPhone Home Screen. A listener uses the same individual Audiobookshelf account across browsers. Your PC can stay off.

[Library sharing](#library-sharing) · [Send an invitation](#choose-books-and-invite-listeners) · [Connect a device](#connect-in-the-app) · [Manage a listener](#manage-a-listener)

## Android Companion in Chrome

1. Open your host’s HTTPS Pagewave website in Chrome on Android.
2. Tap **⋮ → Add to home screen → Install**.
3. Open **Pagewave** from your home screen and sign in if asked.

Find these steps again in **Friends → More → Devices → Apps & setup → Android · Companion in Chrome**.

## Prepare on the Pi

1. Install [Pi Companion v17.6.0](../pi/README.md#install) alongside Audiobookshelf with the [owner-only Wizarrd integration](wizarrd.md). The owner must be able to list users in Audiobookshelf to issue invitations.
2. Pick a dedicated hostname such as `listen.example.org`. Keep the home Companion address and all administration services private.
3. As the same Pi user who runs Companion, create the optional host file. Replace the example with just your lower-case domain. Wait for playback to finish before restarting.

```sh
umask 077
mkdir -p ~/.config/pagewave-companion
printf '%s\n' 'listen.example.org' > ~/.config/pagewave-companion/friends-host
systemctl --user restart pagewave-companion
curl -fsS -H 'Host: listen.example.org' http://127.0.0.1:46329/health
```

The health check should return version 17.6.0. The second listener is restricted to the Pi's loopback interface. The host file alone does not provide internet access. If startup fails, rename the host file, restart the service and check the hostname, owner integration, file permissions and availability of port 46329.

## Dynamic home IP with Porkbun

A changing public address works with [Porkbun dynamic DNS](https://kb.porkbun.com/article/271-how-to-set-up-dynamic-dns-ddns-on-your-domain). Use a dedicated subdomain such as `listen.example.org` so the main website and email keep their existing DNS records.

1. Compare the router's WAN IPv4 with the public IPv4 reported on the home connection with VPNs off. A private WAN address, a shared address in `100.64.0.0` through `100.127.255.255`, or different addresses can indicate [double NAT or carrier-grade NAT](https://help.ui.com/hc/en-us/articles/235723207-UniFi-Gateway-Port-Forwarding). Check the upstream router or ask your ISP for a public IPv4 that accepts incoming connections. A dynamic one is fine. DNS alone cannot make an unreachable address accessible.
2. Reserve the Pi's LAN address in the router. If Porkbun hosts your DNS, enable [API access](https://kb.porkbun.com/article/190-getting-started-with-the-porkbun-api) for that domain and create a dedicated key limited to the domain and the necessary DNS permissions. Store both credentials privately on the Pi.
3. Run [ddns-updater with the Porkbun provider](https://github.com/qdm12/ddns-updater/blob/master/docs/porkbun.md) on the always-on Pi outside any download VPN. Set `domain` to the full listening hostname and `ip_version` to `ipv4`. Verify that only its A record points to the current public home IPv4. Check for conflicting CNAME or stale AAAA records on this hostname before proceeding.
4. When ready for public access, follow the HTTPS instructions below. Forward TCP 443 to the Pi's HTTPS proxy only. [Caddy can use TLS-ALPN validation on port 443](https://caddyserver.com/docs/automatic-https#tls-alpn-challenge). Keep the Friends listener on loopback. Test over mobile data and check DNS again after an IP change. Cached records can take time to expire.

## Connect HTTPS

Use a dedicated HTTPS virtual host on a reverse proxy on the Pi. Preserve Host, Origin, Authorization, cookies and Range. Allow the native `/pw/v1/` path, including POST bodies up to 16 KiB. Disable request body and credential logging. Apply connection and request limits at the edge. Never forward the home Companion port, Audiobookshelf, Wizarrd, SSH or download services to friends. The example below assumes a new, independently configured [Caddy site](https://caddyserver.com/docs/automatic-https). Check existing virtual hosts, bindings, firewall and certificate validation before enabling it.

```caddyfile
listen.example.org {
    request_body {
        max_size 16KB
    }
    reverse_proxy 127.0.0.1:46329
}
```

For a direct route, point only the listen DNS record at your reachable address. Route HTTPS to your proxy and arrange domain validation. If your ISP uses carrier-grade NAT or you cannot forward a port, use a managed outbound tunnel with a custom domain and an origin restricted to the Friends listener. Consider who can see traffic at the TLS endpoint. No tunnel is included or started by Pagewave.

Before inviting anyone, test from a different network. Verify a valid certificate, the private library sign-in screen, a denied unsigned request to `/profiles`, and an inaccessible owner dashboard. Test with a restricted listener and a sample book first. If you see a home-network trust checkbox, stop and correct the proxy target.

## Library sharing

Open **Settings → Manage friends** on home Companion. Read the message above the invitation form to check the sharing mode. Both modes require an invitation. Installing v14.7.1 preserves the current mode.

| What happens | Tagged books (default) | Whole library (opt-in) |
| --- | --- | --- |
| Which books appear? | Books with the exact **Pagewave Friends** tag that the listener can access | All playable audiobooks in one selected Audiobookshelf library, including explicit titles |
| What happens after a scan? | Add the tag to share a new book | New books appear automatically. Refresh the library to see them. |
| Can friends read attached EPUBs? | Yes, if the listener has EPUB access | Yes by default on new invitations, including Guest. The host can change this per listener. |
| How do I withdraw a book? | Remove its sharing tag | Removing the tag has no effect. Move it out of the shared library and rescan, or limit individual listeners to an allowed selection. |

**Share only audio and text you can distribute to your listeners.** Check the full catalogue before opting in. Future imports to that library also become visible. Personal shelves, listening positions and stream limits stay separate. Hosts can allow downloads of every playable audiobook in Pagewave or keep individual approval. Editing and server administration stay with the host.

### Set up whole-library sharing

This is a server configuration in v14.7.1. **Manage friends** displays the mode and lets you edit individual access. There is no switch in the invitation form.

1. Back up the Companion settings and profile databases and record existing Audiobookshelf user permissions. Pause playback and finish pending requests. On the Pi, stop Companion with `systemctl --user stop pagewave-companion.service`.
2. Identify the selected audiobook library’s ID in Audiobookshelf. For each participating friend, keep the same **User** account. Allow only that library, all tags and explicit content. Clear selected tags and tag exclusions. Leave downloads, uploads, updates, deletion and e-reader creation disabled. Never grant administrator rights. Direct Audiobookshelf access observes its own permissions, so keep that service private.
3. As the Pi user who installed Companion, run the following in the installed Companion directory. Replace `LIBRARY_ID` with the selected library ID. This records the owner and library for the standard installation. It does not edit user accounts or change existing listener filters.

```sh
cd "$(systemctl --user show -p WorkingDirectory --value pagewave-companion.service)" &&
python3 -B - 'LIBRARY_ID' <<'PY'
from pathlib import Path
import sqlite3, sys
import circle, missing
library = sys.argv[1]
bridge = missing.configured()
if library == 'LIBRARY_ID' or not bridge:
    raise SystemExit('Check the library ID and owner integration.')
circle.library_access(library)
path = Path.home() / '.local/share/pagewave-companion/statistics-sessions-46328-13378/circle.sqlite3'
with sqlite3.connect(path.as_uri() + '?mode=rw', uri=True) as db:
    db.execute("INSERT INTO controls(key,val) VALUES('friendsLibrary',?)", (bridge.owner + ':' + library,))
db.close()
PY
```

4. Start Companion with `systemctl --user start pagewave-companion.service`. Check the version and the message in **Manage friends**. Under **Listeners**, review each account’s filters and **Read attached EPUBs** setting. To give a listener the whole collection, turn off their book filter and enable EPUBs. Keep suspended and revoked accounts closed.
5. Use a separate listener account to check an untagged book, an attached EPUB and a newly scanned title. Existing listeners can refresh or sign back in with the same account. If sign-in fails, check that the Audiobookshelf permissions match the configured mode and that the invitation is active.

The setup command expects an initialized Friends server in tagged mode. It refuses to replace an existing selection. To revert, stop Companion, restore the prior Audiobookshelf permissions, remove only the `friendsLibrary` setting from the `controls` table and restart Companion. Review any invitations issued in whole-library mode before restoring access.

### Listen to the same book together

Use a different login for each person. Each account has its own audio stream and saved position. If one person seeks or pauses, the other keeps listening. The **Friend** limit of one stream applies to a single account. If a device asks to take over playback, check whether both devices are signed in as the same person.

## Friends in v14

Upgrade **Pi Companion first**, then reopen the website and update the Windows and Android / Fire TV apps. Use the home Companion on a trusted network to manage the server. Keep both the home interface and Audiobookshelf private.

### Manage access from home

Open **Settings → Manage friends → Listeners**. Existing accounts start with the Friend limits and retain their previous request and social sharing permissions. Choose a preset for a new invitation or edit an account to customise the limits.

| Preset | Signed-in sessions | Concurrent streams | EPUBs | Requests or votes per rolling 24 hours | Default expiry |
| --- | ---: | ---: | --- | ---: | --- |
| Family | 5 | 2 | Yes | 5 | None |
| Friend | 3 | 1 | Yes | 5 | None |
| Guest | 1 | 1 | No | 0 | 7 days |

- In either [sharing mode](#library-sharing), a restricted listener sees only shared books matching an allowed book, series, author or genre. An empty restricted list shares nothing. Collections organise books within those permissions. The Guest preset starts with EPUBs enabled in whole-library mode.
- A browser and an installed app can each use a session on the same device. At the stream limit the listener can choose to transfer playback. Two listeners with separate logins can play the same title independently.
- On your home network, use **Settings → Server dashboard** in Companion or **Settings → Home services → Listening now** in Windows. The Windows view is read-only. To sign out a device or lock remote access, open Companion.
- The dashboard refreshes every 10 seconds while visible. It shows Pagewave Friends streams, including the title, author, device and last reported position. Buffering can count as a stream. Previously buffered audio may still play after disconnection. Direct Audiobookshelf sessions and linked owner sessions are outside this view.
- **Last streamed** shows each friend’s last book, cover when available, elapsed time, duration and percentage, newest first. The time is local to the device viewing the dashboard. Progress reflects the last position reported by the player. Older entries show “Progress unavailable” until playback resumes. Opening a book or buffering audio alone does not count. The entry survives sign-out and Companion restarts. Playing a different book replaces it. Revoking access removes it from the dashboard and the active database. Older backups may still contain previous entries.
- **Recently active** separates paused, switched and disconnected devices from active streams. The server can take 45 seconds to detect a lost connection. It keeps the last reported book per inactive session in memory for up to 15 minutes from pause or last contact. Sign-out or a Companion restart clears the entry. Signed-in devices, sign-in history and bandwidth are separate.
- Disconnect a single session or suspend an account to block further access. Emergency lockdown closes remote sessions. Use the home dashboard to reopen access.

### Listen with friends

Open **Friends** from a shared account. On Companion and Windows use **Discover**, **Shelves** or **Requests**. Use **You** for your inbox and profile, then **More** for group features. The menu adapts to your permissions. On Android and Fire TV use Back to return to the previous menu. **Discover** brings together shared collections, recent additions, recommendations, series, samples and a surprise pick. Choose books for your own queue, wish list or shelves. Set your avatar and playback preferences under **Edit profile**. The host sees your device, current title and progress during playback and can see recent progress for up to 15 minutes afterwards. The host also keeps the last title, position and play time until you stream a different book. This is separate from opting in to share with other friends. Popularity contributions are optional and a title needs at least two contributors to appear.

Use **Requests** to suggest a book or vote for an existing suggestion. Matching open requests for the same title and author are combined. Other eligible listeners can see new requested titles and vote totals without seeing who voted. The host updates the status manually. A request or vote never starts a download or import. Open **Inbox** for announcements and updates in the app. Club activity and challenges depend on the account's social settings.

## Choose books and invite listeners

In v21.5, **Catalogue & requests** starts off for new invites. Existing listeners keep their permissions. See [Discover, automation and offline copies](discover.md) before enabling these options.

1. Check your [sharing mode](#library-sharing). In tagged mode, edit a book in Audiobookshelf and add the exact tag **Pagewave Friends**. In whole-library mode, scan the selected library and check the titles before inviting anyone.
2. Sign in to the home Companion as the configured owner. Choose **Settings → Manage friends** using the cog at the top right. Windows offers **Settings → Connections → Home services → Manage friends**. On Android or Fire TV choose **Settings → Home services → Manage friends**. These links open your local Companion without sending your password or session in the link.
3. Enter a new username, choose whether to allow catalogue requests and group sharing, then select **Create account & invite**. Confirm the username. Pagewave creates an Audiobookshelf User with the configured sharing scope. New accounts have explicit content disabled in tagged mode and enabled in whole-library mode. Downloads, uploads, edits, deletions and e-reader creation stay disabled. You can also select **Choose an account** for an existing restricted user.
4. For new accounts, send the private link only. It gives whoever opens it the ability to set the password once within 24 hours. Copy it on your trusted home network because home Companion uses unencrypted HTTP. If a link is lost, choose **New password setup link** on the pending listener. The previous link stops working.
5. On the HTTPS Friends site, the username is already filled in. The listener chooses and confirms a password (at least 12 characters, up to 72 UTF-8 bytes), then selects **Accept invitation**. The host never sees the chosen password in Pagewave. On a shared device, untick **Keep me signed in** before accepting.

For friends, **Keep me signed in** starts ticked on a new browser. It keeps you signed in for up to 30 days across Companion updates. The browser remembers if you untick it. Temporary sessions end on restart, so you may need to sign in once after upgrading. On iPhone, use the same Home Screen icon or Safari each time. If the library is temporarily unavailable, wait for Companion to reconnect or select **Try again**.

Invitations sent before v14.4.0 and invitations for existing Audiobookshelf accounts still use the existing username and password. If a new account creation is interrupted, check **Listeners** and Audiobookshelf before retrying.

### Read a shared EPUB

With EPUB permission, tap **Read EPUB** on the cover in the web player. See [Read while listening](../pi/README.md#read-while-listening) for automatic page turns and manual sync. On Windows, Android or Fire TV, start the same book first, then choose **Read EPUB → Follow audio**. This follows completed [CavaAlign timings](../pi/README.md#local-narration-timing). Companion checks access on each section request. Previously delivered audio and text can remain on the device.

## Manage a listener

Open **Settings → Manage friends → Listeners** on home Companion and expand a name. The owner needs permission to edit the restricted account in Audiobookshelf. These actions are unavailable through the public listener, even on linked owner devices.

- **Rename** changes the Audiobookshelf username and signs that listener out of Pagewave. Their password, reading progress, shelves and access settings stay with the same account. If they have a pending password setup, send the replacement link.
- **Reset password by link** immediately replaces the current password, signs the listener out and cancels earlier setup links. Send the new link privately. They choose the new password on the Friends website before signing in on other devices. Resetting also changes their Audiobookshelf password.
- **Suspend** stops Friends access until you choose **Restore**. Use **Save access** for book filters, permissions, device limits and expiry. **Revoke** ends Friends membership. Suspending or revoking Friends access does not disable a separate direct Audiobookshelf login.
- **Remove user** ends Pagewave access, cancels invitations and removes the account from **Listeners**. You can also remove a revoked listener. Their separate Audiobookshelf account, password and history remain. To bring them back, use **Invite an existing user**.

## Listen as the owner away from home

Use the private **home** Companion as the configured owner. A public username and password alone cannot open the owner's library. Keep the public route on the dedicated Friends listener.

1. On trusted home Wi-Fi open **Settings → My devices → Create my device link**. Keep the link private. It works once for ten minutes. A new link cancels the unused one. A Companion restart cancels pending links.
2. Choose **Open on this device** or open the entire link in the browser you plan to use. Confirm your HTTPS hostname and sign in with your own Audiobookshelf account. Choose **Keep me signed in** only on a private browser for up to 30 days. If using the iPhone Home Screen app, copy a fresh link, choose **Have an owner device link?** on its sign-in screen and paste it there. In v13.3.0, **Keep me signed in** also trusts this browser. After the 30-day session ends, use your username and password from anywhere. Signing out ends the session and leaves the device trusted. The separate browser cookie renews on remembered sign-in and can last up to 400 days. Clearing browser data, using another browser or losing that cookie requires a fresh link at home.
3. To link a native app, choose **Home → My server** in that remote browser (formerly **Link a device**). Enter your password there, then choose **Get pairing code**. In the Windows, Android or Fire TV **Pagewave Server** screen enter the same domain, choose **Use a one-time device code** and enter the eight digits within five minutes. Each code works once. Link each app once on v13.3.0, then enter your normal username and password on that server when its session expires. Disconnecting the server or clearing app data removes the saved device proof. Older app installations may need one final pairing. Older Android builds call it **Use a one-time code from my phone**.
4. Remote playback uses your own Audiobookshelf library and progress. The remote interface keeps administration, invitations, Wizarrd and imports at home. Linking a device changes no shared tags or friend permissions.
5. Lost a device? In the home **My devices** screen choose **Revoke my remote access** and confirm. All your trusted devices, remote sessions and outstanding codes stop working. Friends and local sessions stay connected. Buffered audio may still play.

Windows uses one synced source per main profile. Leave an existing direct Audiobookshelf connection in place and use your linked browser if you need both on the same PC.

## Connect in the app

Accept the invitation in your browser once. The welcome page shows your username and a **Copy** button for the server domain. Choose **Explore library** to start listening in the browser, or expand your device for a download and connection instructions. On iPhone or iPad, use Safari’s **Share → Add to Home Screen**.

Already accepted? Open the Friends website, sign in and choose **Friends → More → Devices → Apps & setup**. You can use the same account and password on other devices without requesting a new invitation.

Use the same domain as your invitation. The native clients require working HTTPS with a trusted certificate. No public access is enabled by installing this update alone.

- **Windows** · In Settings → Connections choose **Pagewave Server**, enter the domain, username and password, then connect. Windows uses one synced server at a time. An existing Audiobookshelf connection stays in place. The browser option remains available for a second library. Only the main Windows profile syncs.
- **Android and Fire TV** · Choose **Pagewave Server** on the source screen. Enter the domain. Sign in with your username and password or tick **Use a one-time device code**. In your phone browser, open the Friends website, sign in and select **Friends → More → Devices → Get pairing code**. Enter your password there. Type the eight digits into the app within five minutes. Generating a new code cancels the previous one. Never send the code to someone else.
- **iPhone** · Continue using Safari or the Home Screen app. Use the same listener account for a shared position.
- **Playback and sync** · Stream shared titles, use chapters and sync positions, ratings and notes. Statistics are optional. Use [Pagewave Offline](../pi/README.md#pagewave-offline) for individual titles or all playable audiobooks, depending on your host’s setting. Re-sharing through Pagewave Connect stays disabled. Open Friends in the app for shelves, requests and clubs.

## My profile

Sign in to **Pagewave Server** as an invited listener. Open **Friends → My profile** in Companion, Windows, Android or Fire TV. Password and device controls need Companion v14.5.0 on the host and an up-to-date app.

- **Sync audiobook speed.** Choose a speed in the player while connected. The Pi saves it for your account. Open a book with the same account on Companion, Windows, Android or Fire TV to use it there. Podcasts and Listen Party have separate speeds.
- **Personalise listening.** Choose a display name, avatar, accent, speed, skip interval and sleep timer. Decide whether your plays count towards anonymous popularity. Select **Save preferences** in Companion or Windows. Android and Fire TV save each choice as you make it. Your host manages your sign-in username, access and permissions.
- **Change password.** Enter your current password, then enter the new one twice. Use at least 12 characters and at most 72 UTF-8 bytes. Select **Update password**. This changes the password for the same Audiobookshelf account and signs out your other devices. If this device needs to reconnect, use the new password. Your shelves and listening history stay with the account.
- **Sign out other devices.** Confirm to end your other Pagewave Friends sessions without changing your password. This device stays signed in. Both security actions cancel unused pairing codes.

Forgot your password? Ask your host for a [private reset link](#manage-a-listener). Keep the link and your password private.

## Resume in Companion

Tap **Listen** to open the current player. If you closed it, Listen opens your most recently played shared book at its saved position, paused. A finished book opens at the beginning for a replay. Books marked DNF are skipped. On your first visit, choose a book in **Library**. To browse unfinished books, open **Home → In progress**.

## Friends ratings

In Library, a gold star on a cover shows the Friends average out of six. A **You** label shows your personal score on each rated book, even if you keep it private. Open the rating controls for the vote count. A series stack combines all shared votes for the volumes in the stack. For example, four scores of 4, 4, 4 and 5 give the series 4.25 even if the next book has no rating. Each vote counts equally and unrated volumes do not lower the score.

Choose **Friends · highest rated** in the library sort menu. On Fire TV, open **Filters & sort → Sort by**. Higher averages come first. Ties favour more votes, then alphabetical order. Unrated books appear last. Stacks sort by their combined average. Open a stack to see individual scores in reading order. Windows also offers **My highest rated** for personal scores.

Each account, including the host, can contribute one rating per shared audiobook. Friends need **Clubs & sharing** and access to the book. The host needs [rating sync](guide.md#ratings-across-devices) enabled.

| Device | How to include a score |
| --- | --- |
| Windows | Open **Book details**, select your stars and choose **Include my rating** once the score syncs. |
| iPhone Companion | Tap **☆ Rate** or your stars on the player cover. Choose your score, tick **Include my rating for this book** and tap **Save**. |
| Android and Fire TV | Open **Rate book** in the player or **Book tools**, pick a score, tick **Include my rating for this book** and choose **Save**. On TV use the left and right arrows for quarter stars. |

Open **Rating sharing** inside the rating controls, or on Windows under **Settings → Connections** with sync enabled. Changes here take effect immediately across your account.

- **Share new ratings with friends** controls newly synced scores. Existing sharing choices stay as they are. You can still exclude individual books.
- **Share all existing ratings** includes every private score already synced to the server, even books you previously excluded. This action leaves the default for new ratings unchanged.
- **Make all existing ratings private** withdraws all your votes and keeps the scores on your account. Switch off new rating sharing too if you want to keep future scores private.

Sharing starts off for every account. Friends see the average out of six and the count from the first vote. A single rating shows that exact score. Pagewave does not list who voted, though friends in a small group may be able to infer your score.

Editing a shared score updates the average. To withdraw your vote and keep your personal score, select **Remove my rating from average** on Windows or untick the box and save. After you clear a score, a new rating uses your current default. If the server is offline, wait for sync before changing sharing. Separate audiobook editions have separate averages.

## Listening now

When a friend chooses to share a book you can play, a **Listening now** row appears on Home and in Companion’s **Friends → Discover**. Select their card to listen from your own saved place. Your playback stays independent. If nobody is sharing an available title, the row disappears.

Sharing starts **off** for every account. Friends with **Clubs & sharing** can see the row without sharing their own listening.

- **Companion and Windows** — Open **Friends → My profile**, tick **Share what I’m playing in Listening now** and select **Save preferences**.
- **Android and Fire TV** — Open **Friends → My profile → Listening now** and choose **Share**. Select the same setting again to switch it off.

Your choice applies across your Pagewave Friends devices. Other friends see your avatar, display name (or “A friend” if blank) and the current book. They do not see your position, device or history. The row refreshes while Home is open. After a pause or opt-out, allow a refresh for your card to disappear. If a device disconnects, its play signal expires after 45 seconds.

This choice is separate from anonymous popularity counts and the host's home dashboard. Install Companion v15.4.0 or later on the server and update the apps to use this feature.

### Share as the host

With Companion and the apps on v15.4.1 or later, open **My sharing** on any one of your owner devices.

| Device | Where to find it |
| --- | --- |
| Companion on home Wi-Fi | Settings → My sharing |
| Linked Companion away from home | Home → My server |
| Windows at home | Settings → Home services → My sharing |
| Android or Fire TV at home | Home services → My sharing |
| Linked Windows, Android or Fire TV | Friends → My server, then look for the sharing controls |

Tick **Share what I’m playing with friends**, enter an optional display name and avatar emoji, then select **Save sharing**. Blank fields default to 🦊 Host. The choice starts off and applies to the owner account across devices. To switch it off, clear the checkbox and save.

Only a current Pagewave play signal for an Audiobookshelf book can show a card. The app needs a connection to Companion. Friends need **Clubs & sharing** and access to that book. A private title stays hidden. Listeners see your chosen name, avatar and book, with no login, position, device or listening history. Your choice leaves the host dashboard and everyone else's permissions unchanged.

## Listening as the server owner

Use your existing owner sign-in. On Companion or Windows at home, go to **Home → Friends**. On Android use **Friends** on Home, and on Fire TV choose **Friends** in the top navigation. Linked devices can also open **My server → Friends**. Windows needs the linked Companion connection at home.

Discover shared books, follow series, build your queue and shelves, check the inbox, join the monthly challenge and participate in club discussions. Your listener profile and listening preferences are separate from account administration. There is no self-request button. Use **My sharing** to choose whether to show your current title. Opening Friends leaves that choice unchanged.

Use **Manage friends** on the home network for invitations, permissions and requests from other listeners. Linking a device remotely does not expose those controls.

## Your Friends profile

Open **Friends** to see your avatar, display name and Listening now preference. Use **Edit profile** to change what you share. Open **Inbox** for messages, **Shelves** for saved lists or **Discover** for shared books and recommendations. Requests and Listen Party appear when your account has access.

## Companion book options

Tap **•••** in the audiobook player. The cover and title identify the current book. **Transcript** and **Add bookmark** are at the top. Use the switch to change **Smart Resume** on this device. Download options appear when available for your book and account.

**Remove from Continue** closes the player and hides the title from both Continue and In progress. Your position stays saved. Playing it again restores it. Use **Mark as DNF** separately if you decided to stop reading.

## Smart Resume and offline audiobooks

Smart Resume replays 10 seconds after a five-minute break, 20 seconds after an hour and 30 seconds after a day. Short breaks and manual jumps keep your exact place. This applies to solo audiobooks. Use Playback settings on Windows, the player’s bookmark options in Companion or Settings → Personalise on Android and Fire TV to turn it off.

For automatic downloads, enable **Save next audiobook at 90%** separately on each device. Use Downloads on Windows, Downloads → Download settings in Companion or Settings → Personalise on Android and Fire TV. Keep the app open with a Wi-Fi or Ethernet connection. If your browser cannot identify the connection, open Downloads and confirm the queued book yourself. The app looks for a single accessible next volume with matching series and author. It skips gaps, ambiguous editions and finished books. It uses your existing storage limit. Removing finished copies remains a separate setting.

Before travelling, open Downloads online. Windows checks the track files. On Android and Fire TV, open the saved audiobook and choose **Offline files → Plan a trip**. In Companion, choose **Plan a trip**, then **Check offline files** to inspect the saved audio blocks, attached text and access expiry. See [Check a trip](reading-across-devices.md#check-a-trip). Try playback and reading without a network connection before leaving.

## Listen Party

Use **v26.0.0** on Companion, Windows, Android and Fire TV for [listening groups and room controls](listen-together.md). Everyone signs in to the same Pagewave server with their own account. Friends need **Clubs & sharing** and access to the same shared recording. An invite code alone cannot grant book access.

| Device | Open Listen Party |
| --- | --- |
| iPhone or browser | **Home → Listen Party** |
| Windows | **Home → Listen Party** |
| Android or Fire TV | **Home → Listen Party** |

Linked owners can also use **My server**. On Android or Fire TV close the regular player before opening a room.

1. Select **Choose another audiobook** to browse recent listens or search by title, author, series or volume. Use the arrow keys or TV remote to select a cover. **Back** keeps your previous choice. In v24.9.0, use **Choose starting chapter** to select the beginning or a chapter before you choose **Create party**. By default, the host starts at their saved position or at the beginning of a finished book. Choosing a chapter affects only this room. To avoid spoilers, check the time before pressing Play.
2. Choose **Invite** in Companion or **Invite friends** in the other apps and select an eligible listener. On Android and Fire TV, select **Ready to listen** first. Any host can invite friends and the server owner. Only people who can play the recording may join.
3. Open Pagewave on the same server. In the invitation, choose **Join** or **Decline**. You have up to ten minutes while the party is open. For a one-off party, a trusted listener can enter the 12-character room code in **Listen Party**. For a named group, use a direct invitation to add a new member. Choose **Ready to listen** if prompted.
4. The host controls play, pause, jumps and speed. Each person uses their own volume. Reactions appear briefly to the room. If a browser blocks playback, tap **Enable audio**. If you fall behind, you can [rejoin live or catch up gradually](listen-together.md#rejoin-after-stepping-away).
5. Choose **Leave** or **End party**. Keep your original place or explicitly **Save party position**. Closing the app without saving leaves your personal place alone. Bookmarks stay personal.

**Companion** uses the audiobook cover, chapter picker, progress bar and playback buttons you already know. Use **Minimise** or swipe down on the cover to browse. Tap the mini-player to return. Tap the avatars to see everyone in the room or **•••** for reactions. On mobile Companion, use your device’s volume buttons. Desktop browsers have a separate volume slider and mute button.

**Android and Fire TV** use their regular audiobook layout. Select **Volume** to adjust just your device. Choose the avatars for the roster and private room code. Guests can pause locally with the centre playback button and rejoin with Play or **Catch up**.

**Listen Party 2.0 (v24.12.0)**

When the host presses Play, ready devices prepare audio together. The buffer target grows on slower connections. The server allows up to 30 seconds to prepare, then starts a shared three-second countdown. Keep the player open until you hear audio. Older players can join but may start later.

Tap the avatars to see who is synced (green), catching up (amber), buffering (blue) or reconnecting (red). A slow connection affects that listener by default. If you want to wait for each other, the host can turn on **Pause for everyone when buffering** in **In the room**. A sustained stall then pauses the party for another preparation and countdown. Guests who deliberately pause locally can still step away.

The home owner can open **Pagewave Admin → Listen Parties** to check each live device’s buffer, round-trip time, timing difference, stalls, corrections and reconnects. Buffer figures on Android and Fire TV are estimates. These figures are only available during a live room and stay out of party history.

**Listen with your screen locked.** Start playback before locking the screen or switching apps. The Listen Party banner shows your role. Lock Screen Play and Pause control the room for the host. As a listener, use **Pause for me** to step away and **Rejoin live** to return to the room’s current position. Personal progress stays separate.

Leave the app open in the background. iOS can suspend a web app, especially after a pause. Commands and track changes may wait until you reopen Companion. If prompted, tap **Enable audio**. Each device streams its own audio and normal stream limits apply.

A ready device that reports going into the background has up to 30 minutes between check-ins. An unexpected foreground host disconnect pauses the room after about 12 seconds. Rejoin with the same code within 90 seconds in that case. Choose **End party** before closing the app to free your account immediately. Rooms support 12 accounts, one device per account, for up to 12 hours. Restarting Companion ends rooms.

**Party privacy.** The server owner sees the title, host, participants and times. Once playback starts, those details stay in the private Admin tracker for 30 days after the party. Hosts see eligible listeners’ display names and avatars when choosing whom to invite. Participants see profiles, readiness, reported playback status, reactions, pause requests and votes to continue. Room codes, tickets, reactions and discussions stay out of the tracker. Party streams count toward device and stream limits and do not appear in **Listening now**. Named groups keep a shared bookmark and session summaries. [Personal party recaps](reading-journey.md) are opt-in.

On Windows, the party uses the usual audiobook player at the bottom of the window. Select the avatars on the party strip to see who has joined. Mute and volume affect only your device. The host can choose a chapter, jump forward or back, scrub the timeline or change speed. Each guest can pause locally and rejoin the live position.

## Listening together

- **Shelves** are private. Select a shared title and enter a shelf name to save it. Choose Listen to open its player. Home uses that listener's own progress and recommendations. Ratings, bookmarks and notes use the listener's profile.
- **Requests** accepts a title and author. Optional searches send your query to the Audible catalogue via Wizarrd. Friends can request a book or vote for it. Only the host can approve it.
- **Activity** shows deliberately posted recommendations, reviews and updates to members with sharing enabled. Keep these spoiler-free. Use Remove to retract a post.
- **Clubs** are created by the host for named members and one shared title. Choose a minimum progress percentage for each message. The server withholds it until the reader reaches that point in Audiobookshelf. Seeking forward or marking a book complete can reveal later messages.
- **Challenge** is voluntary. Enable personal statistics on Home and join to share a display name and total listening minutes for the current UTC month, including previously recorded time that month. The goal defaults to 600 minutes. Leaving hides your score. Membership resets monthly.

## Browse from Home

On Companion, Android and Fire TV, use the main playback button on Home to return to your current audiobook. On phones, look below the book for genres. On Fire TV, move right to the genre tiles. Choose one to open the library with that genre selected and any earlier search cleared. Choose **All genres** to browse the full list.

Counts reflect books available to your account. A book can appear in several genres. If your books have no genres yet, you can still open **Library** to browse them. Shortcuts such as **Listen Party** and **Request a book** depend on your account permissions.

## Find a book, Missing books and Settings

On the home network, open **Find a book** with an authorised account. Choose Audiobooks or EPUBs where available. Enter the title or author and use filters to narrow the results. On Windows and Companion, expand **Sources & limits** to check the service before retrying. Selecting a title opens its editions. Review the recording before approving a download.

In **Missing books**, use **Missing** to see gaps by series, **Upcoming** to check future releases and **Activity** to follow transfers and review imports. **Search** beside a title looks for that volume. **Search series** lets you review several volumes together. A missing count describes gaps in the catalogue, not the number of transfers.

On Windows, search **Settings** or choose a category. In home Companion, open the settings cog and search for a tool such as **Search health** or **Smart Inbox**. On Android and Fire TV, open **Settings** and choose **Home services** for owner tools. The available shortcuts depend on the account and connection. Invited listeners can use **Request a book** when their host allows requests.

## Shared comics and manga

Install Companion and update the desktop or Android app to **v19.3.0** or later. On the home network the owner can open **Library → Comics → Inbox → Share with friends** and confirm **Share all volumes**. Sharing starts off on new installations.

Every active friend can read all current and future published volumes, including mature material. Audiobook filters do not limit this separate shelf. Only share material you have permission to share. Verified automatic imports appear as soon as they join the shelf. Pending reviews and original files stay private.

Friends can open **Library → Comics** while online or choose **Continue reading** on Home. Pages, bookmarks, completion, personal ratings and reading preferences sync separately per account. Hosts can enable [offline reading and podcasts](../pi/README.md#pagewave-offline) for all active friends. Only the owner can acquire new volumes, edit them or manage Inbox. Pagewave serves images for reading, so it cannot prevent screen capture.

To stop access, choose **Stop sharing** in the same Inbox and confirm. New page requests stop and saved positions remain. Already displayed or buffered pages may still be visible.

## Browse shared books

Open **Friends** on Windows, Android, Fire TV or Companion. **You** opens first. Choose [Discover](discover.md) for the catalogue. Choose **Listen Party** to start or join a room. Browse **Recently shared** and **Popular with friends** when available. Select a cover for listening, sample and queue controls. Use the arrows on Windows or Left and Right on the TV remote to browse a row.

Choose **All shared books** to search by title, author or series. **Surprise me** picks an unplayed book when there are at least two to choose from. Use **Home** to resume your own audiobook.

Open **Shelves** for your queue, wishlist, series and personal shelves. On Android and Fire TV you’ll also find your host’s collections there. **My profile** stays in the header. If **Requests** is visible, look under **More** for **Inbox**. The tools you see depend on your host’s permissions.

On Companion, open **Library** to search by title, series, author or narrator. Tap the circular arrow next to search to refresh. Use **Genres** to filter the shelf and **All genres** to remove the genre filter.

## Request a book from Home

On Companion, sign in to Pagewave Server with your friend account and open **Home → Discover**. Choose **Request an audiobook or ebook** if reading is enabled, or **Request an audiobook** otherwise. You can also open `/discover#request` directly. Owners can [save private requests](discover.md#private-owner-requests) from a linked phone. On Android or Fire TV, open Discover from Home.

Enter the title and author, or search the catalogue and choose an edition. Select the format you need. For an audiobook already in the library, **Request EPUB** asks for the text. **Play audiobook** opens the existing copy. Follow the confirmation shown for that result. Track progress under **Requests** (**Book requests** on Android and Fire TV). A private owner request uses a separate list. See [Find a book and keep your place](reading-across-devices.md).

The shortcut needs Companion v15.2.3 or later and an account with **Catalogue & requests** enabled by the host. Owners review listener requests in **Pagewave Admin → Requests → Review requests**. Updating does not grant anyone new permissions.

## Fulfilling a request

Hosts with Wizarrd should install the [combined v14.6.0 Pi update](reliability.md#upgrade-an-existing-pi) first. Sign in to home Companion with the owner account. In tagged mode that account needs permission to edit book tags in Audiobookshelf. Existing requests stay manual until you choose an action.

1. Tap the **bell** in home Companion or open **Pagewave Admin → Requests → Review requests**. Windows owners with a connected home Companion account can open a request from the notification centre. This opens the private home page, which may ask you to sign in.
2. Choose **Approve & fulfil** only for recordings you can download and share. Torrents can upload while downloading. Confirm once for this request. The Pi searches the catalogue and your enabled recording sources. A single exact title and author match must have narrator and runtime information. The recording must have narrator evidence, a strong score of at least 85, a seeder and no edition warnings.
3. The Pi tracks that transfer, verifies the recording before import and waits for Audiobookshelf to index it. It checks the edition and requester’s permissions. Tagged mode adds **Pagewave Friends** alongside existing tags. Whole-library mode checks that the import landed in the selected library and leaves tags alone. This makes the book available to **all eligible friends**. Each listener’s restrictions still apply.
4. Requesters and voters with access can open the **bell → Inbox** in Companion to listen. These are in-app alerts. Keep the app open or return to it to check for updates.

Use **Refresh requests** for the latest status. If asked, sign in again at home to finish sharing. A partial search, duplicate, uncertain edition or missing receipt can leave a request in **Needs review**. Check **Activity** and Audiobookshelf before starting another transfer. Pagewave never repeats an uncertain submission automatically.

For full manual control, choose **Approve manually**. Find the recording, review the download and import, and add the share tag only in tagged mode. Select the shared copy and choose **Mark available** when it is ready.

### Remove a book request

In **Pagewave Admin → Requests → Review requests**, choose **Remove request** and confirm the title, format and requester. This clears that request for all voters. It leaves library files and past notifications in place. Listeners can request the same title again within their usual quota.

The button is hidden during active work and when a submission is unresolved. Check Activity before changing a transfer’s status. Open **Removed requests** below the queue to see the last 20 removals and their histories. Only the owner can see this list.

## Manage access and data

Change permissions or revoke a listener under **Manage friends**. Revocation blocks further browser and native Friends requests and stops ongoing media delivery at the next periodic check. Already buffered audio may still play. To withdraw a book, follow the instructions for your [sharing mode](#library-sharing). Disable the separate Audiobookshelf account there too if it is no longer needed. Revocation retains previous posts, club membership and profile data for that account.

Native device sessions last up to 30 days. The Pi keeps device session digests and Audiobookshelf refresh grants separate from browser sessions and profile backups. The Pi stores membership, invitation digests, shelves, requests, posts and challenges in `circle.sqlite3` beside Companion's profile databases. Daily snapshots keep seven copies and exclude raw invitation links, login credentials and audio. Protect these files as private. To disable remote listening, withdraw the HTTPS route, rename the host file and restart Companion.

## Verify changes locally

In a development checkout, run `python -B tests/friends.py` for tagged sharing and `python -B tests/friends.py --whole-library` for simultaneous streams, independent positions, EPUB access and future additions. Add `--ui` with Node, Playwright WebKit, Edge (Chromium outside Windows) and OpenSSL installed to exercise both the owner and invited browser using a temporary local TLS server. Add `--android` after running `firetv/build.ps1 -Test` with the JDK on PATH. On Windows, add `--windows` after `build.ps1 -Test`. These checks use local test accounts.

The Windows WebKit media process can reject the temporary test certificate before requesting audio. The test reports that specific TLS limitation separately. It also checks authenticated audio ranges and signed-out rejection. Edge exercises the full Friends stream, and `python -B tests/pi_test.py --webkit` exercises playback and read-along in WebKit over loopback HTTP. For a device check, use Safari with the real HTTPS address, play and skip in both directions, pause, then reopen Listen.
