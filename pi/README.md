# Pagewave Companion for Raspberry Pi

Listen in Safari with Windows switched off. The Pi serves the Pagewave player and connects to Audiobookshelf on the same Pi. A cloud with a tick beside Pagewave confirms that Audiobookshelf saved your place. If a save fails, the player shows a retry message. Install the Pi archive separately to update the version served to Safari.

## Install

Use a Raspberry Pi running Linux with Python 3.9 or newer, iproute2, systemd user services and a configured Audiobookshelf instance at `http://127.0.0.1:13378`. The installer checks that address before changing anything. No pip packages or changes to the Audiobookshelf container are needed.

1. Get the **Pagewave-7.4.0-Pi.tar.gz** archive and its **.sha256** file from the [Pi release](https://github.com/jetrocket1/pagewave/releases/tag/v7.4.0) and put them in a fresh directory on the Pi.
2. In that directory run these commands as your normal user. Replace the example IP with the Pi's home network address.

```sh
sha256sum -c Pagewave-7.4.0-Pi.tar.gz.sha256
tar -xzf Pagewave-7.4.0-Pi.tar.gz
sh install.sh 192.168.1.50
```

The installer creates a user service called `pagewave-companion` and enables lingering for that user so it runs without an SSH session. If your system requires an administrator to enable lingering, follow the printed command. A DHCP reservation keeps the address stable. Rerun setup after a change of address. Use `systemctl --user status pagewave-companion` to check the service.

## Open on iPhone

1. Join the same trusted home Wi-Fi. In Safari visit the address printed by the installer, for example `http://192.168.1.50:46328/`. The Windows shortcut uses a different address.
2. Use **Share → Add to Home Screen** and enable **Open as Web App** if shown. Open the new icon.
3. Sign in using the same Audiobookshelf account as the other devices. There is no Windows pairing code. Library access follows that account's permissions. Windows-only profiles, restrictions, ratings and journals are separate.
4. Pick a book and tap Play if Safari asks. Pause and wait for **Saved to Audiobookshelf** before switching. Refresh the other app's library, then open the book. Windows needs Audiobookshelf sync enabled. Use direct Audiobookshelf sign-in on Fire TV or Android.

The player reads the latest position when opening a title and sends playback progress about every five seconds, on pause and on completion. If the server's position changed since opening, playback pauses and you can reopen from the library. Avoid playing the same book on two devices at once. The server does not provide an atomic lock across apps. If the network drops, keep the player open and retry before switching. The Pi must stay on and the audio format must play in Safari. There is no offline cache.

## Privacy and removal

Use this on a trusted private network only. HTTP sends credentials, cookies and audio unencrypted. Never forward port 46328 to the internet. The service binds to the specified IPv4 address and accepts clients on that subnet. It uses the local Audiobookshelf password login. It keeps access and refresh tokens in Pi memory and sets an HTTP-only session cookie. Sign out on a shared device. Sessions last up to 30 days and end earlier on service restart, token expiry or sign-out.

Stop and disable the service with `systemctl --user disable --now pagewave-companion`. To remove it, delete the unit `~/.config/systemd/user/pagewave-companion.service` and the files under `~/.local/share/pagewave-companion`, then run `systemctl --user daemon-reload`. If lingering was previously off, you may disable it with `loginctl disable-linger "$USER"` after checking no other services depend on it. Your books and progress remain in Audiobookshelf.

## From source

Run `python3 -B tests/pi_test.py` for the loopback integration tests and `python3 -B pi/package.py` to build the release in `build/release`. The archive includes only the Pi service, installer, guide and shared player assets.
