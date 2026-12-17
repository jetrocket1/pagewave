# Pagewave home server

## Server dashboard

Pagewave checks three services on the same home server. Open **Settings → Connections → Server dashboard** on Windows as the library owner, **Settings → Server dashboard** on Fire TV, or **Personalise → Server dashboard** on Android.

The dashboard appears for a direct connection to Audiobookshelf at `http://<private IPv4 address>:13378/` on a trusted home network. Connections through a domain name, HTTPS, a reverse proxy path, or Pagewave Connect keep their existing behaviour. Keep HTTPS if you already use it. Local HTTP traffic is unencrypted.

| Service | What the check tells you |
| --- | --- |
| Audiobookshelf · 13378 | **Ready** means the server reports that initial setup is complete. Use library sync to check your individual account. |
| [Pi Companion](../pi/README.md) · 46328 | The running player version. See the [Pi installation guide](../pi/README.md#install) for updates. |
| [AudioBook Wizarrd](https://github.com/moritzfrey95-beep/audiobook-wizarrd) · 8790 | Whether administrator sign-in is enabled. Open the displayed address in a browser to check the library link, series and automation settings. |

Open the dashboard or choose **Check again** to run a fresh read-only check. Pagewave uses the saved host and these three ports. It sends no library credentials and follows no redirects. An unexpected reply means the service did not return the expected status. If a service is unreachable, check the network, port and whether the service is running. Both Companion and Wizarrd are optional.

For a monitoring-only trial, protect Wizarrd with a separate admin password and leave download clients, automatic searches, imports and library folder mounts off. Only link Audiobookshelf when you are comfortable sending series and author names to external catalogues. Use a dedicated account limited to the intended library. The dashboard only reports status. Open the Windows owner profile to manage missing books.

## What is available

| Windows version | What it added |
| --- | --- |
| 7.5.1 | [Optional server metadata](guide.md#audiobookshelf) for linked books |
| 7.6 | [Missing and upcoming books](wizarrd.md#find-the-next-volume) for monitored series |
| 7.7 | [Search and individual download approval](wizarrd.md#choose-a-recording) |
| 7.8 | [Import review](wizarrd.md#review-and-import) with file and destination checks |
| 7.9 | [Live progress and import alerts](guide.md#live-download-progress) |
| 7.10 | [Pause, resume and cancel](guide.md#control-a-download) on supported transfers |

Windows and Pi Companion 7.11 also support [standalone catalogue search](wizarrd.md#find-a-standalone-book) and separate manual approvals. Companion needs the [owner configuration](../pi/README.md#missing-books).

Start with the [illustrated walkthrough](wizarrd.md) or [printable guide](Pagewave-Missing-Books-Guide.pdf). These controls need the corresponding [server integration](../pi/wizarrd/README.md). The dashboard on Android and Fire TV only checks services. Use the Windows owner profile or an authorised Pi Companion account for approvals.

## What runs with the PC off

The Pi can run Audiobookshelf, Companion, Wizarrd and a configured download client independently. Already queued transfers continue there. Automatic searching and importing follow the policy configured on the server. Opening Pagewave does not activate an unattended queue.

For manual approval, leave automatic search and import off on the server. Use **Missing books → Activity** to check each transfer. Windows import notifications require Pagewave to be running. A server download does not automatically make an offline copy on your phone.

[Original design notes and proposals](https://github.com/jetrocket1/pagewave/blob/v7.10.0/docs/automatic-downloads-plan.md) are retained for historical context.