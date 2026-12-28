# Pagewave 26.7

This guide covers **Pagewave 26.7.0**. Use the Companion server first, then update Windows, Android and Fire TV. Reload Companion on each phone. Open **Downloads** online in the browser or Home Screen app you use for travel. Existing accounts, prices and access rules stay as they are.

## 26.4 · Keep your place and plan a trip

- **Resume** shows the save destination, recent save time where available and whether a copy is downloaded. A paired browser saves to its PC. **Waiting to sync** means you still need a connection. Pause and use the retry or refresh control.
- **Two places to review** means two devices moved the same book. On Companion, choose **Compare positions** for a streamed save or **Compare in Downloads** for a downloaded copy. Listen to a short preview of each, then choose **Use device**, **Use server** or **Decide later**. A newer save prompts a fresh comparison. The other time stays in Book options for up to seven days on the same browser login and recording. Keep this browser data until you have finished. [Recover positions on each platform](reading-across-devices.md#recover-a-position).
- **Data & Streaming** estimates audio at your playback speed. Balanced at 48 kbps uses about 21.6 MB per listening hour at 1× or 32.4 MB at 1.5×. A 30-minute trip at 1.5× uses about 16.2 MB. Original recordings vary. Downloads, cover art, skipped buffers and retries can change the total. [Network settings](data-streaming.md).
- **Downloads → Check for my trip** checks a saved book in Companion. Set minutes, speed and an optional return date. If the first title is short, add a second saved book. Choose **Check trip files** after editing the plan. Check audio, optional EPUB, space, access and waiting saves. On Android and Fire TV use **Plan trip** in Downloads, choose a book, then **Check files**. Browser storage estimates can differ from free space on the phone. Finally play a few seconds in airplane mode in the app you will take with you. Safari and an iPhone Home Screen app can hold separate copies.
- **Podcasts** protects saved, queued and partly played episodes during optional automatic cleanup. The owner can preview how much would be removed, pause and resume the policy. [Review podcast cleanup](podcasts.md#keep-the-newest-seven).

## 26.5 · Set up your devices

| Goal | How to do it |
| --- | --- |
| Simplify Home | In Companion and Windows, use **Edit shortcuts**, choose which actions to show and save. These choices belong to the current profile on this device. |
| Revisit a book | Under **Recently finished**, open **Replay ending · More**. Hear the final two minutes without changing completion, start again or play the next volume when available. |
| Use one hand | Choose **Simple player** from the player menu in Companion or Windows. **Standard player** restores the full controls. |
| Move between a TV and a phone | Use the same account and recording. If your account allows one stream, pause the first device before opening the book on the second. Choose **Receive here** on the destination and **Switch device** or **Continue on…** on the source. Leave both open through confirmation. [Handoffs and checkpoints](reading-across-devices.md). |
| Save a passage | Open the EPUB reader and choose **Continue reading → Save this page**. On the other device use **Continue from saved passage**. The text must match the saved edition. The same action is available in the Friends reader, including for standalone EPUBs. Audio stays in place. [Reading and timing corrections](read-along.md#continue-at-the-same-passage). |
| Set your day boundary | Choose **Statistics → Privacy → Home time zone**. The default is UTC. [Personal and shared clocks](reading-journey.md#choose-your-home-time-zone). |
| Sign in to Android or Fire TV | Enter the Pagewave Server domain, choose **Show QR code** and approve on your phone. Check the account and four digits. The request expires in three minutes. [Other sign-in options](friends.md). |
| Find a local copy | Type a title, series or author in **Find a book**. Android and Fire TV can open accessible local matches before you submit a catalogue search. Playback identifies downloaded audio and the current connection where known. |

## 26.6 · Listen with friends

Open **Friends → Inbox** when a requested book arrives. You can play, read or save an eligible copy directly from the notification. Current access, download permission, confirmation and network settings still apply. These are in-app notifications.

In **Listen Party → My listening groups**, schedule a session and choose **Add to calendar**. Pagewave exports a private calendar file with a reminder. Re-export changes or cancellations. Home shows your next session and offers **Join now** when a group is live. Check the readiness list before resuming a shared bookmark. [Schedule and join a session](listen-together.md#organise-the-next-session).

## 26.7 · Check the server

Open **Pagewave Admin → System**. The owner can see active listeners, parties, imports, background jobs, available space, the last verified backup and server warnings. Use **Check for updates** at home to ask GitHub for the latest stable release. The version list compares Companion with recent client reports and reporting workers. Older clients can show **Unknown version**. Client reports are grouped by platform and version in memory and expire after 24 hours or a restart. Devices that have never connected to this server will be absent.

Companion leaves the Windows and Android apps, Audiobookshelf, Smart Inbox, speech processing and alignment workers in place. Upgrade those separately. If a worker shows an older version, check its installation and latest activity report. An old heartbeat, a retrying queue, low storage or an overdue or failed backup needs attention. Use **Processing**, **Smart Inbox** or **Server Manager** to investigate.

### Enable updates from Admin

This is optional. The first 26.7 installation uses the [normal server procedure](../pi/README.md#update-an-existing-pi) once. The managed updater supports the standard Linux user service on a private home IPv4 address, port 46328, a working home Admin page and local Audiobookshelf on port 13378. Keep a verified recovery copy. The standard homepage feed setting in `70-homepage.conf` is supported. Use manual updates for other service overrides.

Run these commands once in the normal server user's terminal, without sudo, after installing the release and checking the home Admin page.

```sh
folder=$(systemctl --user show pagewave-companion.service -p WorkingDirectory --value) &&
test -n "$folder" && cd "$folder" &&
python3 -B update_agent.py enable
```

The setup checks the installed version, service and served assets, then enables **pagewave-update.service** as that user. It adds no network listener. Refresh **System** at home.

1. Choose **Check for updates**. When a newer stable Companion package is available, select **Install when idle** and confirm. Admin pins the selected package for up to seven days. **Cancel scheduled update** is available until the switch is claimed. A newer release or changed package requires a fresh check.
2. Pagewave waits for current activity, including recent playback, rooms, imports, backups and processing. It samples the server twice at least 15 seconds apart, allows at least 90 seconds after playback, checks space and recovery status, then verifies the official Pi archive and its SHA-256 values. It takes an integrity-checked snapshot of local profile databases when present. A configured recovery vault also needs a recent verified backup. A profile snapshot excludes media and is no substitute for a full backup.
3. The server rechecks activity before switching. Requests may briefly be unavailable during the restart. The separate service checks the reported version, actual Admin and Companion scripts, Audiobookshelf status and service state three times in succession. Failed startup restores the previous service definition and release. An interrupted switch is retried as recovery when the updater starts again. Code rollback leaves listener data in place.
4. Refresh **System** and check the result. Reopen the listening app and confirm the expected version, library, position and playback. Check the remote site separately if you use it. The local health check does not test your public proxy.

If recovery needs attention, keep the previous release directories and the private update folder. Check service status and logs as the same user.

```sh
systemctl --user status pagewave-companion.service pagewave-update.service
journalctl --user -u pagewave-update.service -n 40 --no-pager
```

To opt out, cancel any waiting job in Admin and wait for an active installation or recovery to finish. Then run `systemctl --user disable --now pagewave-update.service`. Manual updates remain available.
