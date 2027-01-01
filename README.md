<p align="center">
  <img src="assets/icon.png" width="128" alt="Mori Logo">
</p>

<h1 align="center">Mori</h1>
<p align="center"><em>Save anything, from anywhere.</em></p>
<p align="center"><strong>English</strong> · <a href="translations/README-zh-CN.md">简体中文</a> · <a href="translations/README-id.md">Bahasa Indonesia</a> · <a href="translations/README-es.md">Español</a></p>

<p align="center">
  <img src="https://shieldcn.dev/badge/Version-v4.10.1.svg" alt="Version">
  <a href="https://www.npmjs.com/package/@coflyn/mori"><img src="https://shieldcn.dev/npm/@coflyn/mori.svg" alt="NPM Version"></a>
  <img src="https://shieldcn.dev/github/downloads/coflyn/Mori.svg" alt="Downloads">
  <img src="https://shieldcn.dev/github/stars/coflyn/Mori.svg" alt="Stars">
  <img src="https://shieldcn.dev/github/license/coflyn/Mori.svg" alt="License">
  <img src="https://shieldcn.dev/badge/Platform-Android%20%7C%20iOS%20%7C%20CLI.svg" alt="Platform">
  <a href="https://whatsapp.com/channel/0029VbDXoqs6mYPSVp4UcT2A"><img src="https://shieldcn.dev/badge/WhatsApp-Channel.svg?icon=whatsapp" alt="WhatsApp Channel"></a>
</p>

<div align="center">

Save videos, photos, and audio from 18 platforms with built-in media tools. No watermarks, accounts, or tracking by Mori. Some platforms are processed by third-party download services, listed in [PRIVACY.md](PRIVACY.md).

</div>

## Screenshots

<p align="center">
  <img src="assets/preview-1.webp" width="49%" alt="Mori preview 1">
  <img src="assets/preview-2.webp" width="49%" alt="Mori preview 2">
</p>
<p align="center">
  <img src="assets/preview-3.webp" width="49%" alt="Mori preview 3">
  <img src="assets/preview-4.webp" width="49%" alt="Mori preview 4">
</p>
<p align="center">
  <img src="assets/preview-5.webp" width="49%" alt="Mori preview 5">
  <img src="assets/preview-6.webp" width="49%" alt="Mori preview 6">
</p>
<p align="center">
  <img src="assets/preview-7.webp" width="49%" alt="Mori preview 7">
  <img src="assets/preview-8.webp" width="49%" alt="Mori preview 8">
</p>
<p align="center">
  <img src="assets/preview-9.webp" width="49%" alt="Mori preview 9">
  <img src="assets/preview-10.webp" width="49%" alt="Mori preview 10">
</p>
<p align="center">
  <img src="assets/preview-11.webp" width="49%" alt="Mori preview 11">
  <img src="assets/preview-12.webp" width="49%" alt="Mori preview 12">
</p>
<p align="center">
  <img src="assets/preview-13.webp" width="49%" alt="Mori preview 13">
  <img src="assets/preview-14.webp" width="49%" alt="Mori preview 14">
</p>

---

## Table of contents

1. [How to use](#how-to-use)
2. [Download and installation](#download-and-installation)
3. [Mori CLI (Terminal)](#mori-cli-terminal)
4. [Features](#features)
5. [Built-in tools suite](#built-in-tools-suite)
6. [Supported platforms & scraper engines](#supported-platforms--scraper-engines)
7. [For developers & building from source](#for-developers--building-from-source)
8. [Scraper architecture](#scraper-architecture)
9. [Disclaimer](#disclaimer)
10. [License](#license)

---

## How to use

Download media in three steps:

1. Copy a video, photo, or music link from any supported app.
2. Open Mori. The app reads the clipboard automatically, or tap the Paste button (bottom right) and then Analyze. On Android, you can also tap Share on any post and select Mori.
3. Choose your quality or format and tap Download. Files save directly to your gallery or music folder.

## Download and installation

Pre-compiled packages are available on [GitHub Releases](https://github.com/coflyn/Mori/releases) and [npm](https://www.npmjs.com/package/@coflyn/mori).

| Platform | Package | Guide |
| :--- | :--- | :--- |
| <img src="https://cdn.simpleicons.org/android/3DDC84" width="16" /> Android | `Mori v...apk` | [Installation & Play Protect Guide](GUIDE.md#android-installation--troubleshooting) |
| <img src="https://cdn.simpleicons.org/apple/000000" width="16" /> iOS | `Mori v...ipa` | [AltStore / TrollStore Sideloading](GUIDE.md#ios-sideloading-guide) |
| <img src="https://cdn.simpleicons.org/npm/CB3837" width="16" /> CLI (Desktop & Server) | `npx @coflyn/mori`<br>`npm install -g @coflyn/mori` | [Mori CLI Guide](#mori-cli-terminal) |

> For installation steps and troubleshooting, read the [User Guide (GUIDE.md)](GUIDE.md).

> Note: Standalone desktop GUI apps were replaced by the Mori CLI (`@coflyn/mori`) for direct terminal use and simpler updates without OS security prompts.

---

## Mori CLI (Terminal)

Mori also runs directly in your terminal:

<p align="center">
  <img src="assets/cli.webp" width="85%" alt="Mori CLI Preview">
</p>

```bash
# Run directly without installation
npx @coflyn/mori

# Download any link directly
npx @coflyn/mori <URL>

# Download audio stream only (MP3)
npx @coflyn/mori <URL> -a

# Compile photo album directly into PDF
npx @coflyn/mori <URL> -p
```

Or install globally:

```bash
npm install -g @coflyn/mori
mori
```

CLI features:
- Interactive terminal prompts with arrow-key navigation and slash commands (`/history`, `/play <num>`, `/delete <num>`, `/config`, `/stats`, `/update`, `/clear`).
- Automatic version check on launch alerts you when a newer release is published on npm.
- Concurrent downloads for photo carousels and albums with in-place progress bars.
- In-CLI updates via `mori --update` or `/update`.
- See the [CLI documentation (cli/README.md)](cli/README.md) for full commands and flags.

## Features

- Downloads watermark-free videos, photos, and audio from 18 platforms (TikTok, Instagram, YouTube, Twitter/X, Spotify, Apple Music, SoundCloud, Pinterest, Facebook, Threads, Bandcamp, Pixiv, Bilibili, Douyin, RedNote, Weibo, Reddit, TeraBox).
- Pasted Chinese cloud-drive captions (Quark, UC, Baidu, Xunlei, 115, 123, Lanzou, Aliyun, and similar) keep the link and extraction code. Mori does not download those drives yet.
- Clean Home screen: paste a link, preview the result, rename the title inline, and download, with Gallery, Tools, and the download manager one tap away from the bottom menu.
- Built-in media tools including a video compressor, FPS converter, offline audio extractor, image converter, PDF compressor, Images to PDF, PDF to Images, browser stream sniffer, username availability checker, and anime scene search.
- In-app APK updates directly through GitHub Releases with localized changelogs.
- Customizable filename templates using `{platform}`, `{date}`, `{time}`, `{quality}`, `{num}`, and `{title}`, with persistent sequential counters per platform.
- File size on each quality button before you download, when the server reports it.
- Real-time download progress with byte counters, transfer speed, stall detection, and storage write status.
- Automatic MediaStore indexing so new files show up immediately in device gallery and music apps.
- Custom download folders, including support for external SD cards.
- Full album and playlist downloads for Spotify, Apple Music, and YouTube.
- Parallel downloads with up to 20 concurrent workers for albums and photo carousels.
- Files over 10 MB download over 3 connections and continue after a dropped connection, when the server supports it.
- Floating download bubble with an aggregated progress ring, a list whose rows fill with progress, and pause, resume, and cancel. Paused downloads, batches, and playlists can continue after you close the app.
- Android Share menu integration (Quick Save) to rename and download media without opening the main app.
- Android download notifications with progress, speed, and a Cancel action.
- Batch downloader to queue multiple links at once, pick which results to download, and retry only failed links.
- Built-in media player with timeline scrubbing, double-tap seek, and audio controls.
- Local media gallery to browse and filter saved videos, music, photos, and PDFs.
- Photo carousel to PDF export for offline reading.
- Optional PIN and biometric lock with a selectable scope (Gallery & History, Gallery only, or History only).
- History with favorites, download statistics, an unread indicator, multi-select delete, and a cleanup for entries whose files are gone.
- Light and dark themes with 8 color palettes (default, mint, olive, rose, ocean, lavender, amber, slate).
- Optional Classic Navigation Bar and Liquid (Beta) glass style.
- Diagnostics page with endpoint health checks for every scraper and a copyable report.
- Background downloads with wake-lock support.
- Available in 11 languages (English, Indonesian, Japanese, Korean, Simplified Chinese, Arabic & Kurdish with RTL layout, Russian, Tagalog, Hindi, Spanish).
- No accounts, ads, or tracking, and no Mori server. [PRIVACY.md](PRIVACY.md) lists which links go to third-party services.

---

## Built-in tools suite

The Tools page (bottom-left menu) provides client-side utilities that run locally on your device:

| Tool | Type | Description |
| :--- | :--- | :--- |
| Video Compressor | Offline Utility | Reduces video file size using hardware acceleration with customizable resolution, bitrate, presets, and audio stripping. |
| Media Sniffer | Network Sniffer | Live in-app browser that intercepts video, audio, and HLS (.m3u8) streams while blocking ads and trackers. |
| Video to Audio Extractor | Offline Utility | Decodes local video files (MP4, MKV, WebM, MOV) into WAV or MP3 audio using the Web Audio API. |
| Image Converter & Scaler | Offline Utility | Converts and resizes images between WebP, JPG, and PNG with adjustable quality and resolution scaling. |
| PDF Document Compressor | Offline Utility | Shrinks the images inside a PDF locally with pdf-lib and keeps the text selectable, with three compression presets. |
| Username Checker | Lookup | Checks username availability across 20+ social platforms simultaneously. |
| Anime Scene Search | Lookup | Reverse searches anime screenshots using trace.moe to find anime titles, episode numbers, and timestamps. |
| TikTok Profile Lookup | Lookup | Displays public profile information, stats, follower counts, and avatars. |
| Images to PDF | Offline Utility | Combines multiple JPG, PNG, or WebP images into a single PDF with Fit and A4 presets. |
| PDF to Images | Offline Utility | Renders PDF pages into high-resolution JPG or PNG images. |
| Video FPS Converter | Offline Utility | Converts and resamples video frame rate (15, 24, 30, 60 FPS) with hardware-accelerated MediaRecorder encoding. |

---

## Supported platforms & scraper engines

| Platform | Supported Domains / Formats | Features | Scraper Engine / Provider |
| :--- | :--- | :--- | :--- |
| <img src="https://cdn.simpleicons.org/instagram/E4405F" width="16" /> Instagram | `instagram.com` (`/p/`, `/reel/`, `/stories/`), `instagr.am`, `ddinstagram.com` | Reels / Stories / Photos | Direct Embed Extractor, InDown (`indown.net`) & SnapSave (`snapsave.app`) |
| <img src="https://cdn.simpleicons.org/tiktok/000000" width="16" /> TikTok | `tiktok.com`, `vt.tiktok.com` | Video (No WM) / Slide Photos / Live Photos | TikDownloader (`tikdownloader.io`) & TikTokIO (`tiktokio.com`), TikWM (`tikwm.com`) for photo posts |
| <img src="https://cdn.simpleicons.org/youtube/FF0000" width="16" /> YouTube | `youtube.com`, `youtu.be`, `music.youtube.com` | Playlist / Album / MP4 / MP3 | Ytmp3.gg (`media.ytmp3.gg`) & Ytmp3s.sc (`ytmp3s.sc`) |
| <img src="https://cdn.simpleicons.org/x/000000" width="16" /> Twitter (X) | `twitter.com`, `x.com` | HD Video / GIFs | TwitterVideoDownloader (`twittervideodownloader.com`) & SaveTWT (`savetwt.com`) |
| <img src="https://cdn.simpleicons.org/spotify/1DB954" width="16" /> Spotify | `open.spotify.com` (`track`, `album`, `playlist`, `/s/`) | Playlist / Album / MP3 | SpotiDown (`spotidown.app`) & SoundLoaders (`spotimate.app`) |
| <img src="https://cdn.simpleicons.org/applemusic/FA243C" width="16" /> Apple Music | `music.apple.com` | Album / Playlist / MP3 Track | AplMate (`aplmate.com`) |
| <img src="https://cdn.simpleicons.org/soundcloud/FF5500" width="16" /> SoundCloud | `soundcloud.com`, `on.soundcloud.com` | Track / MP3 / HLS Audio | Direct SoundCloud API (`api-v2.soundcloud.com`, dynamic `client_id`) |
| <img src="https://cdn.simpleicons.org/pinterest/E60023" width="16" /> Pinterest | `pinterest.com`, `pin.it` | Video / HD Images | Direct `pinimg.com` Parser & PinDown (`pindown.io`) |
| <img src="https://cdn.simpleicons.org/facebook/1877F2" width="16" /> Facebook | `facebook.com`, `fb.watch` | Reels / Video up to 1080p | SnapSave (`snapsave.app`) |
| <img src="https://cdn.simpleicons.org/xiaohongshu/FF2442" width="16" /> RedNote | `xiaohongshu.com`, `xhslink.com`, `xhslink.cn`, `rednote.com` | HD Photos / Videos | Direct `__INITIAL_STATE__` SSR Extractor |
| <img src="https://cdn.simpleicons.org/sinaweibo/E6162D" width="16" /> Weibo | `weibo.com`, `weibo.cn`, `m.weibo.cn`, `/tv/show/` | Video / Multi-Photo | Direct `m.weibo.cn` API & Weibo TV (`h5.video.weibo.com`) |
| <img src="https://cdn.simpleicons.org/threads/000000" width="16" /> Threads | `threads.com` | Video / Photo Carousel | Threadster (`threadster.app`) |
| <img src="https://cdn.simpleicons.org/bilibili/00A1D6" width="16" /> Bilibili | `bilibili.com`, `b23.tv`, `bili.im`, `bilibili.tv` | Video / Audio (DASH 1080p) | Direct Bilibili Web API (`api.bilibili.com` & `api.bilibili.tv`) & Wbi Resolver |
| <img src="https://cdn.simpleicons.org/pixiv/0096FA" width="16" /> Pixiv | `pixiv.net` (`artworks`) | Gallery / Ugoira to MP4 | Direct Pixiv AJAX API & Ugoira Zip-to-MP4 Converter |
| <img src="https://cdn.simpleicons.org/tiktok/000000" width="16" /> Douyin | `douyin.com`, `v.douyin.com` | Video (No WM) / Photos | Direct `iesdouyin.com` API & Multi-Marker SSR Resolver |
| <img src="https://cdn.simpleicons.org/bandcamp/1DA1F2" width="16" /> Bandcamp | `*.bandcamp.com` | Track / Album / MP3 | Direct `data-tralbum` Extractor & BandcampDownloader (`bandcampdownloader.app`) |
| <img src="https://cdn.simpleicons.org/reddit/FF4500" width="16" /> Reddit | `reddit.com`, `redd.it` | HD Video (Audio) / Photos | Reddit embed (`embed.reddit.com`), RapidSave fallback |
| <img src="https://cdn.simpleicons.org/box/0061D5" width="16" /> TeraBox | `terabox.com`, `teraboxapp.com`, `1024tera.com`, `teraboxlink` | Direct File / Stream (m3u8) | Sechno (`sechno.com`) |

---

## For developers & building from source

To set up the development environment, contribute translations, or build locally:

- Read [CONTRIBUTING.md](CONTRIBUTING.md) for build requirements and compilation instructions for Android and iOS.
- Read [CHANGELOG.md](CHANGELOG.md) for release history.

<details>
<summary><b>Tech Stack & Project Structure</b></summary>

### Built With

- **JavaScript (ES6+)**: Core application logic and client-side UI.
- **HTML5 & CSS3**: Responsive design system with dark mode.
- **CapacitorJS**: Native Android and iOS bridge for filesystem, share sheet, clipboard, and biometrics.
- **OkHttp (Native Android)**: HTTP client for WebView CORS handling.
- **Cheerio & Axios**: HTML parsing and HTTP requests.
- **pdf-lib**: Client-side PDF generation.

### Project Structure

```
Mori/
├── android/                    # Capacitor Android native project
│   ├── app/src/main/
│   │   ├── java/com/mori/downloader/
│   │   │   ├── DownloadForegroundService.java # Background download persistent service & wake-lock
│   │   │   ├── MainActivity.java   # Main Activity + native HTTP bridge & frame extractor
│   │   │   └── ShareActivity.java  # Native Quick Save Share overlay & MediaStore indexer
│   │   └── res/                # Android layout, drawables, XML configs & splash screens
│   └── gradle/                 # Gradle build scripts & configurations
├── ios/                        # Capacitor iOS Xcode workspace
│   └── App/                    # iOS Xcode project, Info.plist, and CocoaPods
├── cli/                        # Standalone Universal Media Downloader CLI (Node.js)
├── src-scrapers/               # Scraper engine source in TypeScript (18 platforms)
├── scripts/                    # Build & compilation tooling
│   └── compile-scrapers.mjs    # esbuild compilation script for scrapers bundle & checksum manifest
├── landing/                    # Standalone promotional landing page & cross-platform download portal
│   ├── index.html              # Landing page markup & release download links
│   └── style.css               # Landing page responsive styling
├── assets/                     # App icons, mockups, & screenshots
├── public/                     # Frontend web assets (Vanilla JS + CSS)
│   ├── css/                    # Modular CSS architecture
│   │   ├── variables.css       # Design tokens, themes, typography, and corner presets
│   │   ├── base.css            # CSS reset, typography, header, and bottom navigation
│   │   ├── components.css      # Buttons, toast alerts, and floating download bubble
│   │   ├── home.css            # URL input bar, batch textarea, and preview cards
│   │   ├── gallery.css         # Media gallery grid, filtering chips, and search toolbar
│   │   ├── tools.css           # Multi-utility suite layout and modal styles
│   │   ├── history.css         # History layout, summary stats card, and actions bar
│   │   ├── settings.css        # Settings menu list and sub-page transitions
│   │   ├── modals.css          # Modal overlays, PIN keypad, and info dialogs
│   │   ├── rtl.css             # Right-to-Left (RTL) language overrides for Arabic & Kurdish
│   │   └── style.css           # Master stylesheet entry point
│   ├── js/
│   │   ├── app.ts              # Application entry point and startup lifecycle
│   │   ├── components/         # Reusable UI components
│   │   │   └── player.ts       # In-app media player
│   │   ├── downloader/         # Modular native download engine
│   │   │   ├── filename.ts     # Extension resolution, sanitization, and templates
│   │   │   ├── headers.ts      # Platform-specific Referer/Origin headers builder
│   │   │   ├── resolver.ts     # Asynchronous link resolver
│   │   │   ├── storage.ts      # Filesystem persistence and cleanup
│   │   │   └── postProcess.ts  # MediaScanner and notification triggers
│   │   ├── i18n/               # Multi-language translations (10 languages + RTL support)
│   │   │   ├── locales/        # Locale dictionaries (en, id, ja, ko, zh, ar, ru, tl, hi, es)
│   │   │   └── index.ts        # Translation loader and t() helper
│   │   ├── modules/            # Core business logic & application state
│   │   │   ├── authManager.ts  # PIN passcode and biometric lock
│   │   │   ├── batchManager.ts # Multi-link batch queue and playlist manager
│   │   │   ├── bgAnimation.ts  # Live canvas backgrounds
│   │   │   ├── core.ts         # Shared state and constants
│   │   │   ├── download.ts     # Analysis pipeline and download controller
│   │   │   ├── gallery.ts      # Storage scanning and thumbnail caching
│   │   │   ├── history.ts      # Download history manager
│   │   │   ├── intents.ts      # Clipboard auto-detection
│   │   │   ├── modals.ts       # Dialogs and modal helpers
│   │   │   ├── settings/       # Settings subsystems (appearance, storage, language)
│   │   │   ├── settings.ts     # Settings facade
│   │   │   ├── tools/          # Built-in offline & online utilities
│   │   │   │   ├── animeSearch.ts     # Anime scene search via trace.moe
│   │   │   │   ├── audioExtractor.ts  # Video-to-audio extraction via Web Audio API
│   │   │   │   ├── imageConverter.ts  # Image format converter & quality scaler
│   │   │   │   ├── pdfCompressor.ts   # PDF compression via pdf-lib
│   │   │   │   ├── sniffer.ts         # Live browser media stream sniffer
│   │   │   │   ├── storageHelper.ts   # File export and MediaScanner indexing
│   │   │   │   ├── tiktokFinder.ts    # TikTok profile lookup
│   │   │   │   ├── usernameChecker.ts # Multi-platform username checker
│   │   │   │   ├── videoCompressor.ts # Hardware-accelerated local video compressor
│   │   │   │   └── index.ts           # Tools router
│   │   │   └── update.ts       # GitHub release checker & in-app APK updater
│   │   ├── scrapers/           # Scraper runtime loader
│   │   │   ├── bundle.js       # Bundled scraper core (esbuild IIFE, 18 platforms)
│   │   │   └── index.ts        # Scraper bundle loader
│   │   ├── ui/                 # UI presentation layer
│   │   │   ├── downloadBubble.ts # Floating download bubble and dropup manager
│   │   │   ├── nativeDownload.ts # Download flow and progress tracker
│   │   │   ├── result.ts       # Analysis results view and media slider
│   │   │   └── resultModal.ts  # Preview modal and path navigator
│   │   ├── share.ts            # Android Quick Save Share Overlay controller
│   │   ├── ui.ts               # History rendering and gestures
│   │   ├── utils/              # Helper utilities
│   │   │   ├── plugins.ts      # Capacitor plugin registry
│   │   │   ├── http.ts         # User-Agent presets, cookie parser, query serializer
│   │   │   ├── device.ts       # Haptic feedback and wake-lock controls
│   │   │   ├── toast.ts        # Notification toasts
│   │   │   ├── sound.ts        # Audio effects generator
│   │   │   ├── media.ts        # Video thumbnail generator
│   │   │   ├── pdfHelper.ts    # PDF bundling helpers
│   │   │   ├── urlUtils.ts     # URL sanitization
│   │   │   ├── platform.ts     # Platform detection shared by the app and Quick Save
│   │   │   └── index.ts        # Utility helpers export
│   │   └── vendor/             # Third-party libraries (pdf-lib, pdf.js)
│   ├── index.html              # Main application markup
│   └── share.html              # Android Quick Save Share Overlay markup
├── test/                       # Automated test suites
├── capacitor.config.json       # Capacitor configuration
├── package.json                # Project dependencies and build scripts
├── CHANGELOG.md                # Version release history
├── CONTRIBUTING.md             # Developer setup and contribution guidelines
├── GUIDE.md                    # User manual
├── LICENSE                     # GNU General Public License v3.0
├── log.txt                     # Internal development log
└── README.md                   # Project documentation
```

</details>

---

## Scraper architecture

Scrapers are bundled into `public/js/scrapers/bundle.js` using esbuild as an IIFE containing all 18 platform engines.

- Bundled scrapers ship with regular app updates through GitHub Releases.
- The UI, bridge layer, and scraper wrappers are open source under GPL-3.0.
- Platform scraper fixes and updates can be submitted by following [CONTRIBUTING.md](CONTRIBUTING.md).

---

## Disclaimer

- Personal and educational use only: Mori is intended for personal media archiving and research. Users are responsible for complying with local copyright laws and the terms of service of each platform.
- No media hosting: Mori does not host, cache, or redistribute media files on external servers. All downloads execute directly on the user's device.
- Upstream services: Mori queries public web endpoints. If you operate an upstream service and want an endpoint removed, open a GitHub issue or contact riazrepo@gmail.com.

---

## License

Mori is licensed under the [GNU General Public License v3.0 (GPL-3.0)](LICENSE).

- Anyone modifying or redistributing this software must release the complete corresponding source code under GPL-3.0.
- Commercial redistribution, rebranding, or distributing closed-source builds of Mori without adhering to GPL-3.0 is not permitted.
- The Mori name and project logo belong to the original author. Derivative projects must use distinct branding.

---

## Star History

<p align="center">
  <a href="https://star-history.com/#coflyn/Mori&Date">
    <img src="https://api.star-history.com/svg?repos=coflyn/Mori&type=Date" alt="Star History Chart" width="100%" />
  </a>
</p>

---

Developed by coflyn.  
WhatsApp Channel: https://whatsapp.com/channel/0029VbDXoqs6mYPSVp4UcT2A  
GitHub: https://github.com/coflyn  
Instagram: @\_coflyn
