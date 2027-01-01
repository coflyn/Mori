# Privacy

Mori has no accounts, ads, analytics, or tracking code, and there is no Mori server. Your history, files, and settings never leave your device.

Downloading still needs the network. When you paste or share a link, Mori sends it either to the platform itself or to a third-party download service that extracts the media. Like any website you visit, that service sees the link and your IP address. Mori does not run these services, and their own privacy policies apply. To keep your IP address from them, use a VPN or Orbot.

The file itself is downloaded from wherever the service points: usually the platform's own CDN, sometimes the service's server.

## Where each link goes

| Platform | Sent to |
| :--- | :--- |
| Instagram | InDown (`indown.net`) or SnapSave (`snapsave.app`), with Instagram's embed page as the last fallback |
| TikTok | TikTokIO (`tiktokio.com`) or TikDownloader (`tikdownloader.io`). Photo posts go to TikWM (`tikwm.com`). |
| YouTube | YouTube's oEmbed API for the title. Server 1 is ytmp3.gg (`media.ytmp3.gg`, `hub.convert1s.com`, and the download host it assigns to each job). Server 2 is ytmp3s.sc (`ytmp3s.sc`, `*.gammacloud.net`, and its fallback `floral-haze-c337.holy-breeze-fec5.workers.dev`). If one server fails, Mori tries the other. Playlist tracks try ytmp3.gg first. |
| Twitter (X) | TwitterVideoDownloader (`twittervideodownloader.com`) or SaveTWT (`savetwt.com`), plus FxTwitter (`api.fxtwitter.com`) for the tweet text |
| Spotify | SpotiDown (`spotidown.app`) and SoundLoaders (`spotimate.app`, `soundloaders.app`) |
| Apple Music | AplMate (`aplmate.com`) |
| SoundCloud | SoundCloud only |
| Pinterest | Pinterest, then PinDown (`pindown.io`) |
| Facebook | SnapSave (`snapsave.app`). If it fails, Mori reads the public page on `facebook.com` itself. |
| Threads | Threadster (`threadster.app`) |
| Reddit | RapidSave (`rapidsave.com`), and Reddit's oEmbed API for the thumbnail |
| Bandcamp | Bandcamp, then BandcampDownloader (`bandcampdownloader.app`) |
| Pixiv | Pixiv. Images load through `pixiv.re`, and animations (ugoira) are converted by `ugoira.com`. |
| TeraBox | Sechno (`sechno.com`) |
| RedNote, Weibo, Bilibili, Douyin | The platform only |

## Other network requests

- If a thumbnail fails to load, Mori retries it through the image proxy `images.weserv.nl`, which sees the thumbnail URL.
- On startup the app asks GitHub (`api.github.com`) for the latest release. Turn off "Auto Check Updates" in Settings to stop this.
- Some tools use outside services. Anime Scene Search sends your image or image URL to trace.moe. TikTok Profile Lookup uses `tikuserfinder.com`. Username Checker contacts each platform it checks. Media Sniffer is a browser and loads whatever site you open in it.
- The PDF tools may load font maps from `cdn.jsdelivr.net`.
- The CLI downloads Mori Engine updates from this repository on GitHub, and Scrapr from the `coflyn/scrapr` repository.

The other tools in the Tools page work offline.

## What stays on your device

History, favorites, and settings are kept in the app's local storage. The app lock PIN is stored as a hash, not as the digits. Downloaded files are saved to your device and are not uploaded anywhere.
