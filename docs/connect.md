# Pagewave Connect

Listen in the dedicated Pagewave app on Fire OS or in your TV browser while Pagewave runs on your PC. Sharing starts off every time you open Pagewave.

## Pair your TV

1. Open the matching Windows version of Pagewave.
2. Pick a book saved on the PC. For Audiobookshelf, Jellyfin or Google Drive, download the book for offline listening in Pagewave first. Try a short MP3 for the first test.
3. Open Settings > Pagewave Connect. Choose your home Wi-Fi or Ethernet address and a shelf, or choose All local books. Select Start sharing.
4. On the same home network, open Pagewave on Fire TV and enter just the PC address with dots. For the browser version, open Internet on the Samsung TV and enter the full http:// address shown on the PC, including the port number.
5. Use the remote's arrows and centre button to enter the six digits on the TV keypad. Select Pair, then choose a book. If playback doesn't start, select Play.

## Pick up where you left off

Use the on-screen controls for chapters, 15-second skips and speed. With the time bar selected, Left and Right skip 15 seconds. Use Library to return to your books.

Pagewave saves your position to the PC about every five seconds and when you pause. Pause and wait for “Saved on PC” before switching screens. After listening on the PC, pause there and select Refresh in the TV library before resuming. If playback conflicts, return to Library to reload the PC's position.

The TV updates your place and completion in Pagewave. It doesn't add listening minutes to Statistics or send progress to Jellyfin or Audiobookshelf. Streaming-only titles are excluded. Stop and restart sharing after adding books, changing shelf membership or moving files.

## Manage access

Use only a trusted home network. The connection uses unencrypted HTTP, including pairing, session data and audio. Never forward TCP port 46327 to the internet. If Windows asks for network access, allow only your private home network.

Keep the PC awake and Pagewave running. Hide in tray leaves sharing active. Click the Pagewave icon by the Windows clock to reopen it, or right-click to stop sharing.

Each pairing code works once and expires after five minutes or five incorrect attempts. Choose New code to pair again. Up to eight browsers can be paired for up to 12 hours each. Losing the browser cookie or changing the TV's IP address requires pairing again. Select Disconnect next to a device to remove it. Stop sharing or exit Pagewave to disconnect everyone.

## If it won't connect

- Check that the PC and TV are on the same local subnet. Guest Wi-Fi can prevent devices from reaching one another. Choose your actual home adapter on the PC, not a VPN or virtual adapter.
- Try the full address in a phone browser on the same Wi-Fi. If that also fails, check the address, sharing status and Windows private network permissions.
- If the shelf loads but a particular book won't play, check that the file still plays locally. The TV browser must support the audio format. Pagewave streams the original file without converting it.
