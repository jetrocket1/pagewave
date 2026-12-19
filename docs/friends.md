# Pagewave Friends

Invite a few people to listen to titles you have permission to share. The Windows, Android and Fire TV apps open this part of Pagewave in the system browser. Safari can add it to the iPhone Home Screen. A listener uses the same individual Audiobookshelf account across browsers. Your PC can stay off.

## Prepare on the Pi

1. Install [Pi Companion v12](../pi/README.md#install) alongside Audiobookshelf with the [owner-only Wizarrd integration](wizarrd.md). The owner must be able to list users in Audiobookshelf to issue invitations.
2. Pick a dedicated hostname such as `listen.example.org`. Keep the home Companion address and all administration services private.
3. As the same Pi user who runs Companion, create the optional host file. Replace the example with just your lower-case domain. Wait for playback to finish before restarting.

```sh
umask 077
mkdir -p ~/.config/pagewave-companion
printf '%s\n' 'listen.example.org' > ~/.config/pagewave-companion/friends-host
systemctl --user restart pagewave-companion
curl -fsS -H 'Host: listen.example.org' http://127.0.0.1:46329/health
```

The health check should return version 12.0.0. The second listener is restricted to the Pi's loopback interface. The host file alone does not provide internet access. If startup fails, rename the host file, restart the service and check the hostname, owner integration, file permissions and availability of port 46329.

## Connect HTTPS

Use a dedicated HTTPS virtual host on a reverse proxy on the Pi. Preserve Host, Origin, cookies and Range. Disable request body and credential logging. Apply connection and request limits at the edge. Never forward the home Companion port, Audiobookshelf, Wizarrd, SSH or download services to friends. The example below assumes a new, independently configured [Caddy site](https://caddyserver.com/docs/automatic-https). Check existing virtual hosts, bindings, firewall and certificate validation before enabling it.

```caddyfile
listen.example.org {
    request_body {
        max_size 4KB
    }
    reverse_proxy 127.0.0.1:46329
}
```

For a direct route, point only the listen DNS record at your reachable address. Route HTTPS to your proxy and arrange domain validation. If your ISP uses carrier-grade NAT or you cannot forward a port, use a managed outbound tunnel with a custom domain and an origin restricted to the Friends listener. Consider who can see traffic at the TLS endpoint. No tunnel is included or started by Pagewave.

Before inviting anyone, test from a different network. Verify a valid certificate, the private library sign-in screen, a denied unsigned request to `/profiles`, and an inaccessible owner dashboard. Test with a restricted listener and a sample book first. If you see a home-network trust checkbox, stop and correct the proxy target.

## Choose books and invite listeners

1. In Audiobookshelf edit a book and add the exact tag **Pagewave Friends**. Titles without this tag stay outside the shared library. Only tag editions you can share. Audio streamed to another device can be retained by that device.
2. Create a separate active **User** in Audiobookshelf with a unique username and password. Limit library access as appropriate. Turn off access to all tags. Allow **only** Pagewave Friends, with the exclude-selected-tags option off. Disable download, update, delete, upload and e-reader creation. Check explicit content settings too.
3. Sign in to the home Companion as the configured owner. Choose **Home → Manage friends → Choose an account**. Windows offers **Settings → Connections → Pagewave Friends → Manage on Companion**. If someone is missing, check their role and tag permissions.
4. Choose that account. Enable catalogue requests and social features separately if wanted. Both start off. Create the one-time link and send it privately. Share credentials separately. The link expires after 24 hours. Generating a replacement invalidates the previous link.
5. The friend opens the link and signs in to accept. They can sign in again at the same domain after activation. Use **Connections → Pagewave Friends** in Windows or **Pagewave Friends** on the Android or Fire TV source screen. Enter the domain without the invitation fragment. A browser is required. Friends sessions end on a Companion restart, on sign-out or when the session expires.

## Listening together

- **Shelves** are private. Select a shared title and enter a shelf name to save it. Choose Listen to open its player. Home uses that listener's own progress and recommendations. Ratings, bookmarks and notes use the listener's profile.
- **Requests** supports title and author entry. Optional searches send a query to the Audible catalogue via Wizarrd. The host reviews requests and can open Find a book with the title. Approval records the decision only. Downloads, imports and adding the share tag are separate owner actions. Mark the request available once the listener can play it.
- **Activity** shows deliberately posted recommendations, reviews and updates to members with sharing enabled. Keep these spoiler-free. Use Remove to retract a post.
- **Clubs** are created by the host for named members and one tagged title. Choose a minimum progress percentage for each message. The server withholds it until the reader reaches that point in Audiobookshelf. Seeking forward or marking a book complete can reveal later messages.
- **Challenge** is voluntary. Enable personal statistics on Home and join to share a display name and total listening minutes for the current UTC month, including previously recorded time that month. The goal defaults to 600 minutes. Leaving hides your score. Membership resets monthly.

## Manage access and data

Change permissions or revoke a listener under **Manage friends**. Revocation blocks further Friends requests and stops ongoing media delivery at the next periodic check. Already buffered audio may still play. Remove the tag to withdraw a book. Disable the separate Audiobookshelf account there too if it is no longer needed. Revocation retains previous posts, club membership and profile data for that account.

The Pi stores membership, invitation digests, shelves, requests, posts and challenges in `circle.sqlite3` beside Companion's profile databases. Daily snapshots keep seven copies and exclude raw invitation links, login credentials and audio. Protect these files as private. To disable remote listening, withdraw the HTTPS route, rename the host file and restart Companion.

## Verify changes locally

Run `python -B tests/friends.py`. Add `--ui` with Node, Playwright WebKit and OpenSSL installed to exercise both the owner and invited browser using a temporary local TLS server.
