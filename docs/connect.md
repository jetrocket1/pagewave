# Pagewave Connect

[Overview](../README.md) · [Windows guide](guide.md) · [Android and Fire TV](firetv.md) · [Latest downloads](https://github.com/jetrocket1/pagewave/releases/latest)

Listen in the [Android app](firetv.md) on a phone or Fire TV, or in your TV browser while Pagewave runs on your PC. Sharing is off by default.

## Listen without Windows

If your Raspberry Pi runs Audiobookshelf, [install Pagewave Companion on the Pi](../pi/README.md). Open the Pi address on your iPhone and sign in to Audiobookshelf. The Windows pairing code and PC-hosted shortcut below are only for Windows sharing. If the Pi login screen rejects your account, see [Companion sign-in help](../pi/README.md#troubleshoot-sign-in).

## Seamless handoff · v6.4.0

Pause on one device and choose Continue here from Home on another. Pagewave highlights the latest unfinished book from the last seven days.

With Pagewave Connect, a paired Fire TV, Android phone, iPhone, browser or Windows PC can hand off a saved position within the same listener profile. Wait for the position to save, then open or refresh the destination library. Nothing plays automatically.

When signed directly into Audiobookshelf, use the same account and refresh on the receiving device. The server shares playback progress without a reliable source device name, so the label reads Audiobookshelf. If both copies changed independently, review the positions before continuing.

## Pagewave Companion · v6.5.0

Add Pagewave to your iPhone Home Screen. Search your shared books, continue listening, change chapters or speed and skip 15 seconds in either direction.

1. In Windows Settings → Pagewave Connect, select a home network and shelf. For linked Audiobookshelf titles, enable **Include Audiobookshelf streams via this PC**. Start sharing.
2. Open the displayed address in Safari on the same trusted Wi-Fi. Choose Share → Add to Home Screen, turn on Open as Web App if shown, then tap Add.
3. Launch Pagewave from its icon. Enter the six-digit code from Windows and choose your profile. Pair again when the session expires. Keep Windows awake with Pagewave running.

The companion streams through your PC. Your Audiobookshelf credentials stay there. Use only on a trusted home network because Connect uses HTTP. The icon launches a network player with no offline cache. Background and lock screen controls depend on iOS and the browser. Pause and check for Saved on PC before switching devices.

## Pair your phone or TV

1. Open the matching Windows version of Pagewave.
2. Pick a book saved on the PC. For Jellyfin or Google Drive, download the book for offline listening in Pagewave first. For a linked Audiobookshelf library, tick **Include Audiobookshelf streams via this PC** to share without a download. Try a short MP3 for the first test.
3. Open Settings > Pagewave Connect. Choose your home Wi-Fi or Ethernet address and a shelf, or choose All local books. Enable Audiobookshelf streams here if needed. Select Start sharing.
4. The initial code is for the owner. To share with other listeners, [choose listeners](#choose-listeners) and select **New code** first.
5. On the same home network, open Pagewave on Android and enter just the PC address with dots. For the browser version, open Internet on the Samsung TV and enter the full http:// address shown on the PC, including the port number.
6. Enter the six digits shown on the PC. Tap the keypad on a phone or use the remote’s arrows and centre button on a TV. Select **Pair**, then choose a listener if prompted and pick a book. If playback doesn’t start, select **Play**.

## Choose listeners

The Windows owner hosts Connect. The first code grants access to the owner alone. For another listener, tick the profiles you want, untick **Owner** if appropriate and select **New code**. Check the names above the code before sharing it. Each code grants access to every listed listener without their Windows PIN. PINs stay on the PC.

On a device paired with several listeners, choose a portrait at **Who’s listening?** Select your portrait above the books to change listeners. Authorised browsers and apps can see the selected profiles’ illustrations and cropped photo thumbnails. With one listener, the shelf opens directly. Only books on the shared shelf that the listener can access are available. A child must be paired alone. Guests and children with daily time limits stay on Windows.

Pause and let your place save before changing screens. To continue in Windows, switch to the same listener. Switching profiles on Windows stops sharing. Return to the owner and restart sharing before using Connect again. To change a device’s access, disconnect it or select **Forget**, then pair again. Existing devices retain owner access until revoked. Automatic sharing at sign-in requires an unlocked owner at startup.

For the browser picker, update Windows to v5.4.3 or later, start sharing and reload the Connect address. Click or tap a portrait, or use the remote’s arrows and centre button. The mint check shows who is listening. The gold outline shows where the remote is pointing. **Back to books** keeps your current shelf and filter. After editing a name, illustration or photo on Windows, select **Refresh** above the books to see the change.

![Choose a listener in the TV browser](images/tv-profiles.png)

## Sharing changes

Removing a book from a shared manual shelf blocks new requests for it. Deleting a shared shelf or editing a smart shelf’s rule also blocks new requests. Smart shelves keep their original selection during playback so a book can move from unread to in progress without cutting off the audio. Restart sharing to include newly added books or recalculate the selection.

For immediate disconnection, use **Forget** or **Disconnect** on Windows. A device may still have buffered audio or offline downloads. Removing access does not erase those copies.

Android and Fire TV encrypt saved PC pairings on the device, including existing pairings when you reopen Pagewave. The browser clears its session cookie when you disconnect successfully. Connect still sends traffic over unencrypted HTTP on your local network. Use it only on a trusted network and never forward its port.

## Pick up where you left off

Use the on-screen controls for chapters, 15-second skips and speed. With the time bar selected, Left and Right skip 15 seconds. Use Library to return to your books.

Pagewave saves your position to the PC about every five seconds and when you pause. Pause and wait for “Saved on PC” before switching screens. After listening on the PC, pause there and select Refresh in the TV library before resuming. If playback conflicts, return to Library to reload the PC's position.

In the Android app, open Book tools to bookmark, add a note, jump to a saved bookmark, rate the current book or continue on the PC. For devices paired with the owner alone, open Connect on the PC and use Send book beside a connected app to hand off the current shared book. Keep the receiving app on its shelf or paused. Listening time is counted when statistics tracking is enabled. Select Refresh to reload changes from another device. The browser shares position and completion only. Direct provider sessions are separate. Stop and restart sharing after changing shelf membership or moving files.

For a phone download, reopen the same shared library and refresh to [sync offline progress](firetv.md#offline-listening-on-a-phone). For [direct Audiobookshelf playback](firetv.md#audiobookshelf-handoff), your place syncs through your server account. Direct Jellyfin playback keeps your place on the device.

## Manage access

Use only a trusted home network. The connection uses unencrypted HTTP, including pairing, session data and audio. Never forward TCP port 46327 to the internet. If Windows asks for network access, allow only your private home network.

Keep the PC awake and Pagewave running. Hide in tray leaves sharing active. Click the Pagewave icon by the Windows clock to reopen it, or right-click to stop sharing.

Each pairing code works once and expires after five minutes or five incorrect attempts. Choose New code to pair again. Up to eight devices can be paired for up to 12 hours each. Select Remember on the PC to trust a paired Android device at its current IP for this shelf across restarts. Forget removes that permission. Trust applies whenever this shelf is shared, including future additions. A change of address can require pairing again.

On a stationary home PC, optionally enable sharing at Windows sign-in before starting. Pagewave starts in the notification area with the same shelf if the adapter name and IP address still match. These can match on another network, so leave this off on travelling laptops. Stop sharing to cancel automatic startup. Closing Pagewave ends live streams but retains saved settings and remembered devices. Discovery broadcasts a service announcement on UDP port 46328 while sharing. Confirm the detected IP address on your PC before pairing.

## If it won't connect

- Check that the PC and TV are on the same local subnet. Guest Wi-Fi can prevent devices from reaching one another. Choose your actual home adapter on the PC, not a VPN or virtual adapter.
- Try the full address in a phone browser on the same Wi-Fi. If that also fails, check the address, sharing status and Windows private network permissions.
- If the shelf loads but a particular book won't play, check that the file still plays locally. The TV browser must support the audio format. Pagewave streams the original file without converting it.
