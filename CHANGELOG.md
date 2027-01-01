# Changelog

All notable changes to **Mori** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [4.10.1] - 2027-01-01

### Added

- The user guide shown on launch warns about modified and resold copies of Mori, and links to the Discord server.
- `GUIDE.md` explains why Play Protect may flag Mori after installation, and how to check where the APK comes from (#54).

### Changed

- Download All follows **Concurrent Downloads** up to 20. It used to stop at 5.
- The video compressor no longer refuses videos over 250 MB. The limit is now on the result, at about 500 MB.
- Tools save files in parts on Android and iOS, so a large result no longer has to fit in memory at once.
- iOS: the app starts through a scene (`UIScene`), which apps built with the iOS 27 SDK need in order to open.
- YouTube Server 2 moved to ytmp3s.sc, and Instagram Server 2 to SnapSave.

### Fixed

- Fixed YouTube on both servers. Server 2 had moved to a new address, and when Server 1 refuses a copyrighted video, Mori now goes straight to Server 2.
- Fixed Spotify failing when SpotiDown asks for a browser check. Mori now uses SoundLoaders, also for single tracks of an album or playlist.
- Fixed Spotify Server 2 labelling single tracks as playlists and playlists as albums.
- Fixed Facebook having no fallback. If SnapSave fails or takes longer than 15 seconds, Mori reads the video from the public Facebook page.
- Fixed Instagram Server 2, and Instagram posts being titled "InDown".
- Fixed photos missing from Gallery when they were saved while it was still scanning.

---

## [4.10.0] - 2026-12-24

### Added

- **Parallel downloads per file** on Android and iOS: files over 10 MB download in 10 MB parts over 3 connections. All downloads share 8 connections, and every file keeps at least one. After a dropped connection, only the missing bytes are requested again. Servers that do not support this still use a single connection.
- **Pause and resume**: downloads get a pause button when the server supports it. After you close the app, unfinished downloads come back as paused and continue with one tap. The rest of a batch or playlist is kept too.
- **Quick Save** shows the title and thumbnail, lets you rename the file, and shows the progress of each download. Files saved from it now light the red dot on History.
- **Remove entries without files** in History's edit mode clears entries that failed, were never downloaded, or whose files you deleted. Favorites and unfinished downloads are kept, and no file is touched.
- **Proxy links**: fxtwitter, vxtwitter, fixupx, fixvx, kkinstagram, uuinstagram and eeinstagram links open the media directly, with no server to choose. If the proxy fails, Mori falls back to the usual servers.

### Changed

- New Gallery: the All tab shows photos and videos in two columns at their own proportions, and the Video, Audio, Photo and PDF tabs are lists with name, date and size. Delete a file with a long press or from the viewer.
- Gallery also shows files that History knows about, including those in older save folders. Android may ask for media access to find files from an earlier install.
- New download list: each row fills as the file downloads, with the speed first. Failed downloads stay until you close them.
- Without All Files access, a custom folder such as `Foo` is always saved under `Download/Mori/Foo` on Android, in both the app and Quick Save.
- Swiping left or right changes pages only with the Classic Navigation Bar.
- Fonts ship with the app, so opening Mori no longer contacts Google Fonts.
- YouTube Server 2 now uses ytmp3.click and lists formats right away. It converts only the format you pick.

### Removed

- **Bypass SSL** setting. It never had any effect, and a working version would have let others on the network read your downloads.

### Fixed

- Fixed RedNote share links, YouTube Server 2, TikTok Server 1, Spotify Server 1, and Douyin video links.
- Fixed Skip Duplicate URL skipping the other tracks of a playlist, album or carousel after the first one was saved.
- Fixed Cancel waiting for the whole file to finish downloading.
- Fixed opening the app breaking a Quick Save download that was still running.
- Fixed Force IPv4 having no effect on Android. The setting is now hidden on iOS.
- Fixed Mori being closed when Android stops its WebView. The page now reloads.
- Fixed Gallery redrawing every card while scrolling.
- Fixed Quick Save always using the light theme.
- Fixed tracks being numbered out of order in Apple Music albums with 100 or more songs.
- Fixed accessibility gaps: controls work with a keyboard and screen readers, main buttons are at least 44px, status colors are readable in the light theme, and you can pinch to zoom.

---

## [4.9.0] - 2026-12-17

### Added

- **Classic Navigation Bar** in Settings → Look & feel: brings back the bottom navbar and the v4.7.0 Home controls, with Paste inside the input and a full-width Analyze button. Off by default.
- **Liquid (Beta)** glass style in Settings → Look & feel → Glassmorphism. With the Classic Navigation Bar on, holding the navbar lifts a water drop that follows your finger. On Android the edges also bend what is behind them; iOS uses a plain blur.
- **File sizes before download**: quality buttons in the app and Quick Save show the size when the server reports it (#52).
- **Facebook 1080p**, rendered through SnapSave when the post offers it (#52).
- **TikTok live photos**: photo posts save live photos as MP4, still slides as photos, and the sound as MP3.
- **Reddit galleries**, saved at original size.
- **Private DNS** shortcut in Settings → Network (Android), which opens the system network settings.
- A privacy page (`PRIVACY.md`) that lists the third-party services Mori contacts.

### Changed

- Reddit posts are read from Reddit's own embed page, with every available resolution up to 1080p. RapidSave is now only a fallback (#49).
- Compress PDF shrinks only the images inside the file, so text stays selectable and links keep working. If the result would not be smaller, Mori says so and saves nothing.
- YouTube downloads in the app, Quick Save, and CLI share one converter module.
- Gallery keeps more thumbnails between launches and no longer re-sorts the whole list on every scroll.
- Privacy Lock accepts the phone's PIN or pattern as a fallback for fingerprint, and hides Mori's preview in Recents on Android 13 and newer.
- Corrected typos, made Indonesian terms consistent, and added missing translations.

### Removed

- **Link Resolver** tool. It depended on third-party bypass services that kept breaking. Tools now has 11 items.
- **DNS over HTTPS** setting. It never changed which DNS server requests used, and it sent the hostnames you opened to Google or Cloudflare. Use Private DNS instead.

### Fixed

- Fixed YouTube Server 2, which failed on every download.
- Fixed non-Latin and accented titles being stripped from filenames, and parallel downloads with the same title overwriting each other.
- Fixed auto-clear deleting favorites from History, and made full storage drop old download links before whole entries.
- Fixed a finished Quick Save download stopping the notification and wake lock of other downloads.
- Fixed long downloads stopping after an hour with the screen off, and a crash at Android 15's background time limit.
- Fixed Cancel on a batch or playlist also stopping other downloads.
- Fixed Quick Save using different folders from the app, failing on links followed by Chinese text, and writing to History in Incognito Mode.
- Fixed compressed video and FPS results being lost when you switched to another app.
- Fixed Gallery reporting a file as deleted when it was not.
- Fixed the Request Timeout setting having no effect on Android.

### Security

- Removed a share intent path in the main activity that let another app run JavaScript inside Mori.
- Closed script injection through History thumbnails and Quick Save button labels.
- Fixed a Privacy Lock bypass that let someone set a new PIN without knowing the old one. Five wrong PINs now start a timeout that doubles with each further mistake.

---

## [4.8.0] - 2026-12-05

### Added

- **Redesigned Home**: left-aligned header with quick Settings (top left) and History (top right) buttons, a loading spinner next to the Mori title, an outlined "Media link" input, and a bottom-left menu with a dropup for Gallery, Tools, and the Downloads bubble (red dot while downloads are active).
- **Split Paste / Analyze FAB**: a single 52px Paste button when the input is empty; once a link is entered, Paste shrinks to a 40px compact button above the Analyze button.
- **Rename Title**: pencil button next to Copy Caption turns the title into an inline input (Enter/blur or ✓ to save, Esc to cancel). The new title is used for filenames (single, Download All, PDF), copy caption, and History, with a confirmation toast (#36).
- **SoundCloud & Weibo Support** (18 platforms total):
  - SoundCloud: direct scraper with `on.soundcloud.com` shortlink resolving, dynamic `client_id` extraction, `api-v2.soundcloud.com/resolve`, progressive MP3 first, then HLS audio merged into `.m4a` with per-segment progress.
  - Weibo: direct scraper via `m.weibo.cn` (with `$render_data` fallback) for MP4 videos and multi-photo posts including retweets, plus Weibo TV (`/tv/show/<oid>`) through `h5.video.weibo.com` without login.
- **8 Color Palettes** (Material You style) in Settings → Appearance: default, mint, olive, rose, ocean, lavender, amber, and slate, each with light and dark previews.
- **Diagnostics Page** in Settings: platform/version/viewport summary, connection, storage and history count, active network config, native bridge status, health check for 22 endpoints (GitHub OTA plus all 16 scrapers with S1/S2), the 10 latest errors, and a Copy diagnostics report (JSON) button.
- **History Multi-Select**: checkboxes in Edit mode with a sticky Delete (N) button to remove several items in one confirmation, alongside single delete.
- **Batch Modal Selection**: per-item checkboxes before Download all (N) and a Retry failed button that re-analyzes only failed links.
- **Unread History Dot**: red dot on the History icon when a new download is saved, cleared when History is opened.
- **Lock Scope** for Privacy Lock: lock Gallery & History, Gallery only, or History only.
- **Download Settings**: Clean Filename, Skip Duplicate URL, and Download Notifications toggles, plus Concurrent Downloads 10 and 20 at once.
- **Android Download Notification**: progress bar, size and speed info, silent updates, tap to open Mori, and a Cancel action that also clears the bubble and progress UI.
- **Request Feature** link in About & Help; Report a Bug and Request Feature can be sent through GitHub Issues or WhatsApp.
- Buy Me a Coffee link in About & Help and `.github/FUNDING.yml` (Buy Me a Coffee & SociaBuzz).

### Changed

- History, Settings, Tools, and Gallery open as full-screen pages with a Back button. Settings slides in from the left (back button on the right, →), History from the right, and Tools/Gallery from the bottom.
- Settings menu now has 8 items: Storage & Download were split into **Downloads** and **Storage**, and Diagnostics was added. Settings lists are grouped with section dividers, and Hide Progress Bar moved to Downloads.
- Warmer, softer dark mode palette (warm charcoal) with a new `--card-border` token, so structural borders no longer form bright white boxes in dark mode.
- Analyze skeleton now matches the real result card.
- User Guide, Choose Server, confirm dialogs, Batch modal, History buttons, Gallery toolbar, Download Bubble, update popup, and `share.html` restyled with the Home design tokens.
- Sentence case across the UI: removed 47 `text-transform` rules and converted ALL-CAPS strings in 5 locales.
- User Guide, How to Use, and About Mori updated for the new Home layout in all 11 languages, with a warning about long (30+ minute) videos.
- Instagram: Server 1 tries direct embed extraction before falling back, `k_exp` token expiry is validated, more URL variants are detected (`instagr.am`, `ddinstagram.com`), and the SaveVid/SnapSave label is renamed to FastDL.
- Bandcamp extracts `data-tralbum` directly from `*.bandcamp.com` before falling back to bandcampdownloader.app.
- Scrollbars are hidden globally while scrolling still works.
- README badges moved to shieldcn.dev.

### Removed

- Show Gallery Tab and Show Tools Tab toggles in Settings.
- 26 unused i18n keys across all 11 locales.

### Fixed

- Fixed History video/audio still playing after closing the modal with the Back button, and blocked page swipes while a modal or the gallery viewer is open.
- Fixed History cards being clipped by WebKit during fast scrolling.
- Fixed duplicate History items (same URL) not being selectable or deletable individually.
- Fixed TikTokIO downloads hanging (dedicated headers without `Range`, plus connect/read timeouts with fallback).
- Fixed confirm dialogs appearing behind the Gallery viewer.
- Fixed RTL layout (Arabic & Kurdish) for the new Home, share sheet, and controls.
- Fixed lag when switching dark mode or palettes.
- Fixed Live Background particles resetting when the keyboard opens.
- Fixed Weibo image previews on native (no weserv proxy, Weibo Referer, base64 responses).
- Fixed Video Path and Music Path backgrounds overriding Settings lists with glass effects enabled.
- Fixed dropup icons staying highlighted after returning to Home, and the download bubble now fills to 100% before showing Saved (✓).

---

## [4.7.0] - 2026-11-29

### Added

- **Multi-Link Destination Resolver**: upgraded tool to universal Link Resolver supporting Safelinku (`sfl.gl`, `sfl.ink`), Move2Link (`move2link.co`, `move2link.com`), Boost.ink, and generic `.ink` shortlinks with instant direct extraction and client-side base64 decoding.
- **Images to PDF & PDF to Images Tools**:
  - Images to PDF (`img2pdf`): combine multiple images (JPG, PNG, WebP) into a single PDF with Fit and A4 presets via `pdf-lib`.
  - PDF to Images (`pdf2img`): render PDF pages into high-resolution JPG or PNG images with 1.5x and 2.0x HD scale presets via `pdf.js`.
- **Offline Video Compressor Tool**: client-side video compressor using Canvas 2D downscaling and MediaRecorder bitrate regulation (Low, Medium, High, and Custom presets) with zero WASM/FFmpeg dependencies and accurate MP4/WebM duration header patching (`patchMediaDuration`).
- **Offline Video FPS Converter Tool**: hardware-accelerated video frame rate converter supporting 15, 24, 30, 60, and custom 1–120 FPS via canvas stream recording with Web Audio API pass-through.
- **Copy Caption Button**: added `#copyCaptionBtn` to copy full raw captions and titles (including hashtags and emojis) directly to clipboard with visual checkmark feedback.
- **Central Kurdish (ckb) Localization**: added Central Kurdish (کوردی / Sorani) translation across 680+ keys with full RTL (Right-to-Left) layout support (#34).

### Fixed

- Fixed TikTok Server 1 (TikTokIO) scraper endpoint migration to `/api-tik/html`.
- Fixed Facebook SnapSave scraper download link parsing to properly extract direct video downloads.
- Fixed YouTube Server 2 (ytmp3.gl) HTTP 403 authorization error by updating default API key.
- Fixed language and settings dropdown height limit and off-screen viewport clipping (#33).

---

## [4.6.1] - 2026-11-21

### Added

- Direct camera roll save on iOS using native Photos framework (`saveToCameraRoll`) (#27).
- Spanish (es) localization with full translation support (#30).
- Simplified Chinese (zh) share link extraction code parser (#26).
- Multilingual documentation: added Indonesian (`id`), Simplified Chinese (`zh-CN`), and Spanish (`es`) README and installation guides with language switchers.
- Aligned all 9 locale dictionaries to 630 translation keys and added native Android Indonesian string resources (`values-in`).

### Fixed

- Fixed iOS automatic page zoom when tapping input or paste bar (#31).
- Fixed Bilibili stream download failures and 403 access denied responses (#31).
- Fixed History and Gallery memory usage and UI freezing with disk-cached thumbnails and paginated rendering.
- Fixed playlist downloads and dynamic package version resolution in Mori CLI (`v1.2.2`).

---

## [4.6.0] - 2026-11-14

### Added

- **Built-in Offline & Online Tools Suite**:
  - Live in-app browser media sniffer with dynamic network stream interception (`shouldInterceptRequest`) and ad/tracker filtering.
  - Video-to-audio soundtrack extractor running 100% offline via Web Audio API (WAV/MP3 export with stereo/mono modes).
  - Client-side image converter and scaler supporting WebP, JPG, and PNG with quality presets.
  - Client-side PDF document compressor with three compression presets.
  - Multi-platform username availability checker querying 20+ social platforms simultaneously.
  - Anime scene reverse search via screenshot powered by trace.moe.
  - TikTok public profile lookup with follower counts, total likes, and bio details.
  - Shortlink resolver for supported gateway domains.
- **In-App APK Updater & Direct GitHub Installs**:
  - In-app update flow detecting new releases, displaying localized changelog popups in 9 languages, and downloading APKs with in-app progress ring and package installer handoff.
  - Added dedicated iOS update routing to directly download `.ipa` releases or open GitHub Release page.
- **Custom Filename Templates & Persistent Sequential Counters (#21)**:
  - Custom filename patterns (`{platform}`, `{date}`, `{time}`, `{quality}`, `{num}`, `{title}`) with monotonic sequential numbering per platform.
- **Real-Time Download Progress Tracking (#22)**:
  - Byte-level stream tracking, transfer speed, connection stall detection, and storage write status.
- **YouTube Server 2 Migration**:
  - Migrated YouTube Server 2 to `ytmp3.gl` (`api.ytmp3.gl`).

### Fixed

- **Bilibili Multi-Part Parameter Preservation (#23)**:
  - Preserved `?p=` episode parameter when sanitizing Bilibili URLs so multi-part video links aren't deduped into part 1 during batch downloads.
- **Concurrent Downloads & Share History (#24)**:
  - Fixed Android foreground service and wake-lock terminating prematurely when multiple downloads run concurrently.
  - Aligned ShareActivity history truncation with user-configured `mori_history_limit` so favorited items are preserved.
  - Fixed missing `pauseAllMedia` import throwing ReferenceError when app enters background.
  - Automatically purged stale OTA patches on newer app versions.
- **Preview Modal Missing File Status**:
  - Fixed false `(File missing)` status on audio and music cards by mapping audio MIME types dynamically, rendering proper music placeholders, and detecting media readiness via HTML5 audio events.
- **Upstream Security (#25)**:
  - Upgraded `proxy-addr` to 2.0.8 resolving CVE vulnerability.

---

## [4.5.2] - 2026-11-06

### Added

- **Batch Media Format Setting**:
  - Added user preference under Settings -> Behavior Settings (`mori_batch_format`) to select default media format during batch downloads: "Video (Best Available)" or "Audio Only (MP3)".
  - Full localization support across all 9 supported languages (English, Indonesian, Japanese, Chinese, Korean, Russian, Tagalog, Arabic, Hindi).
- **Pure Audio Batch Handling**:
  - Added dedicated audio post handling in batch downloader for pure audio sources (Spotify, Apple Music, Bandcamp) so songs download directly without entering photo carousel or PDF merge logic.
- **Batch YouTube Shorts Normalization**:
  - Added silent Shorts canonicalization in `batchManager.js` (`analyzeUrlSilent`) so queued Shorts links resolve reliably without manual format changes.

### Fixed

- **YouTube Shorts Download (#20)**:
  - Canonicalized YouTube Shorts URLs (`/shorts/VIDEO_ID`) to standard watch links (`https://www.youtube.com/watch?v=VIDEO_ID`) in `cleanUrl`, download module, scrapers, and CLI engine.
  - Canonicalized target YouTube video URLs in `src-scrapers/youtube.js` ensuring downstream converter engines (`convert1s.com`) receive standard watch links.
  - Added dynamic `.shop/` domain support to YouTube headers in `headers.js`.
- **Core Scraper Backend Repairs**:
  - **Instagram**: Migrated to FastDL backend with automated token and expiry extraction (`k_exp`, `k_token`), added direct embed fallback (`/embed/captioned/`), and integrated InDown token caching.
  - **Spotify**: Fixed session cookie loss across Spotimate endpoints (`/en1`, `/api/userverify`, `/action`), replaced fragile regex parsing with DOMParser, and enabled instant direct MP3 link resolution for single tracks.
  - **Bilibili**: Added shortlink redirect resolver for `b23.tv` and `bili.im`, added support for `bilibili.tv` international aid/OGV anime endpoints, and added OpenGraph metadata fallback.
  - **Bandcamp**: Full scraper rewrite using `bandcampdownloader.app` with dynamic CSRF token extraction and complete multi-track album support with 320kbps MP3 streams.
  - **Pixiv**: Added `meta-preload-data` fallback for login-walled/R-18 artworks, added Ugoira MP4 conversion, and added `pixiv.re` reverse-proxy fallback for artwork thumbnails and multi-page galleries.
  - **Threads**: Fixed empty `Cookie: ""` header bug wiping request cookies during media extraction, added guarded `/t/` shortlink redirect resolver, and expanded media selectors.
- **UI & Web Browser Downloads**:
  - Added Pixiv referer header in `result.js` to avoid 403 Forbidden errors when loading artwork preview thumbnails.
  - Added blob-to-objectURL download flow in `nativeDownload.js` when native Capacitor bridge is absent in standard web browsers.

### Changed & Removed

- **Desktop Tauri GUI Retirement & Mori CLI Consolidation**:
  - Retired standalone desktop GUI builds (`.dmg`, `.exe`, `.msi`) previously built with Tauri in favor of the universal standalone **Mori CLI** (`@coflyn/mori` / `npx @coflyn/mori`).
  - Removed `src-tauri/` desktop Rust engine, `@tauri-apps/cli` dependencies, and desktop CI build workflows.
  - Cleaned up obsolete Tauri runtime invocations (`tauriInvoke`, `tauriConvertFileSrc`, `tauri_http_request`) across web, player, and gallery modules.
  - Replaced legacy desktop download cards on the landing page with the official Mori CLI runner.

---

## [4.5.1] - 2026-10-19

### Added

- **Automatic System Language Detection (`i18n`)**:
  - Automatically detect device and browser language on first launch via `navigator.languages` / `navigator.language` and map to 9 supported locales: Simplified Chinese (`zh`), Indonesian (`id`), Japanese (`ja`), Korean (`ko`), Arabic (`ar`), Russian (`ru`), Tagalog (`tl`), Hindi (`hi`), and English (`en`) fallback (#17).
  - Synchronize initial detected language directly to Settings dropdown, active UI texts, and native Android `SharedPreferences`.
  - Added native `Locale.getDefault()` fallback detection in `ShareActivity.java` for Android Share Sheet.
- **Gallery Tab Visibility Toggle**:
  - Added option to toggle "Show Gallery Tab" under Settings -> Look & Feel (`mori_show_gallery`).
  - Hides Gallery from bottom navigation and completely bypasses background disk scanning to save RAM and battery on lower-end devices.
  - Prevents swipe navigation and routing into gallery view when disabled.
- **TikTok `tt.site` Shortlink Recognition**:
  - Added recognition and handling for TikTok `tt.site` shortlink domains across URL cleaners, download managers, batch downloader, and Android share handler.
- **Full Multilingual Localization for Gallery**:
  - Added localized strings for gallery filter chips, sort options, and action toasts across all 9 supported languages.

### Changed & Optimized

- **Gallery Rendering & Scrolling Performance**:
  - Implemented progressive batch rendering (24 items per batch) with `IntersectionObserver` sentinel for smooth infinite scrolling on large media libraries.
  - Replaced linear history lookups with $O(1)$ `Map` indexing, prioritizing cached history thumbnails before requesting native video frame decodes.
  - Added CSS `content-visibility: auto` to prevent rendering offscreen media cards.
- **Startup & Bundle Optimization**:
  - Converted `pdf-lib` and `pdf.js` to on-demand lazy loading, eliminating heavy synchronous script tags from `index.html` to speed up cold startup.
  - Enabled R8 full minification and resource shrinking in Android `build.gradle` with tuned ProGuard rules for a leaner APK footprint.
  - Configured Tauri release profile in `Cargo.toml` (`opt-level = "z"`, LTO, symbol stripping, `codegen-units = 1`) to reduce desktop binary sizes and optimize runtime performance.
- **Asset Updates**:
  - Converted all screenshot previews to high-resolution WebP and added Mori CLI mockup to documentation.

## [4.5.0] - 2026-10-15

### Added

- **Local Media Gallery Module (`gallery.js`)**:
  - Scans downloaded media across Mori directories (`Download/Mori`, `Music/Mori`, `Pictures/Mori`, `Documents/Mori`).
  - Categorizes media into Video (MP4, MKV, MOV, WebM), Audio (MP3, M4A, AAC, Opus, FLAC, WAV), Image (JPG, PNG, WebP, GIF), and PDF documents with filter chips and real-time item counts.
  - Sorting engine supporting Newest, Oldest, Name A-Z, Largest, and Smallest with persistent preference storage (`mori_gallery_sort`).
  - Dedicated Gallery tab on bottom navigation bar with responsive grid layout and custom glassmorphic sort dropdown.
- **In-App Native PDF Viewer**:
  - Bundled offline `pdfjs-dist@3.11.174` legacy UMD build (`public/js/vendor/`), enabling direct high-DPI (2x DPR) canvas rendering inside the gallery modal.
  - Viewport lazy rendering via `IntersectionObserver` with automatic memory cleanup and canvas context destruction on viewer close.
  - Dynamic page 1 cover extraction (`generatePdfCoverThumbnail`) generating 640px JPEG previews for PDF documents lacking history records.
  - Page count subtitle (`X pages · Size`), external app opener button (`openFileExternal`), and graceful fallback to external opener card on load errors.
- **High-Resolution 640px Thumbnails**:
  - Upgraded Android native frame extraction (`MainActivity.java`), web canvas generator, and PDF cover generator to 640px max dimension and 85% JPEG quality.
  - Replaced heavy video elements in the grid with lightweight `<img>` architecture backed by a sequential processing queue (`enqueueThumbTask`) to prevent hardware decoder exhaustion.
  - Added cache versioning (`GALLERY_THUMB_VER = "6"`) in `localStorage` (`mori_gallery_thumbs`) to purge legacy low-res cached thumbnails.
- **Audio Gallery Cover Previews & Grid Thumbnails**:
  - History-style audio presentation in Gallery viewer with album artwork (`getThumbFromHistory`), track title, and native HTML5 controls with local Tauri binary reading (`tauri_read_file_bytes`) and Capacitor fallback.
  - Display album artwork directly on audio cards in the Gallery grid, complete with hover play badge.
- **Gallery Favorites Priority**:
  - Cross-references items against `mori_history` records; favorited media automatically floats to the top of the grid with a red heart badge (`.gallery-fav-badge`) and card border accent (`.is-favorite`).
  - Instant synchronization via `mori_favorite_toggled` and `mori_history_updated` listeners across tabs without requiring app restarts.
- **In-App Cross-Platform File Deletion**:
  - Delete files via card trash button, card long-press (550ms with haptic feedback), or viewer modal header.
  - Native file deletion on Android (`MediaScannerConnection` index purge), Desktop Tauri (`tauri_delete_file`), and Capacitor `Filesystem` fallback.
- **Player Unmute & Dedicated Volume Control**:
  - Added dedicated volume/mute toggle (`.volume-toggle`) in player control bar, accessible in both preview and fullscreen modes.
  - Added floating frosted-glass "Tap to unmute" badge (`.mori-player-unmute-badge`) that appears when browser/WebKit autoplay policies restrict unmuted playback.
  - Decoupled fullscreen button (`.fs-toggle`) into an independent toggle with enter/exit icons and Escape/back key handling.
- **Desktop Tauri Backend Commands**:
  - Implemented `tauri_list_dir` in `src-tauri/src/lib.rs` for recursive directory scanning with file metadata (`name`, `path`, `size`, `modified`).
  - Implemented `tauri_delete_file` for native desktop filesystem file deletion.
- **Instant Auto-Paste & Native Paste Detection**:
  - Reduced cold start and app resume paste delay to 300ms for instant clipboard link detection.
  - Added native `paste` event listener on URL input: pasting via keyboard (Ctrl+V / Cmd+V) or mobile context menu immediately triggers analysis when auto-analyze is enabled.
- **Privacy & Security Integration**:
  - Integrated Gallery page with Mori Privacy Lock system, requiring PIN or biometric authentication if enabled.
  - Auto-locks gallery on app pause/minimize via session state tracking.

### Changed

- **Gallery Sorting & DOM Reordering**: Implemented Map-based DOM card reuse (`cardCache`) in `gallery.js` to preserve existing DOM nodes during sort and filter switches, eliminating video frame decoding and image flicker.
- **Settings Health Audit & Cleanup**: Purged orphaned `autoClearToggle` and `autoClearHistoryToggle` references in `storage.js`, `behavior.js`, and `core.js` in favor of day-based retention select menus, preventing accidental cache purges on launch.
- **Multilingual Localization**: Added full Gallery translation strings across all 9 supported locales (`en`, `id`, `ar`, `hi`, `ja`, `ko`, `ru`, `tl`, `zh`).

### Fixed

- **Scan Concurrency & Duplicate Files**: Replaced boolean lock with `activeScanPromise` request deduplication in `gallery.js`, and stripped directory namespace prefixes on Android to prevent duplicate cards from overlapping storage paths.
- **Video Aspect Ratio & Zoom in Viewer**: Fixed portrait (9:16) videos appearing cropped in gallery viewer modal by enforcing `object-fit: contain` and responsive bounds.
- **Auto-Loop Stalls on Local Media**: Synchronized HTML `loop` attribute alongside IDL property in `player.js` and added `ended` event fallback (`video.currentTime = 0; video.play()`) to prevent loop stalls on local Android WebView media.
- **Error & Exception Auto-Clear**: Integrated `autoClearInputBox()` into scrape error branches and catch blocks in `download.js` to ensure broken URLs clear automatically when auto-clear is enabled.
- **Share Overlay Download Auto-Sync**: Added `mori_app_resumed` listener in `gallery.js` and dispatched `mori_download_ended` upon merging ShareActivity history, allowing media saved via the Share Overlay to appear in Gallery immediately.

---

## [4.4.0] - 2026-10-01

### Added

- **Custom Fullscreen Video Player**: Replaced native WebView fullscreen with a custom cross-platform in-app player featuring header title display with overflow truncation, dual-function mute/fullscreen toggle, 60fps smooth scrubbing on progress seek, DOM portal reparenting to escape clipping containers, and Android hardware back button / Desktop `Escape` key listeners.
- **Batch Photo Download & PDF Export**: Concurrently download all photos in carousels and slideshows (Instagram, TikTok, Pixiv, Douyin, RedNote) or compile them into a formatted PDF document with live download bubble tracking.
- **Reddit & TeraBox Platform Support**: Expanded supported platforms to 16 with RapidSave Reddit extraction (video with audio, tracks, photos) and Sechno TeraBox folder and file extraction with streaming.
- **Persistent Monochrome Floating Download Bubble**: Expandable bottom-left dropup manager tracking up to 5 concurrent downloads with live progress rings, individual cancel actions, and auto-dismissal on completion.
- **Concurrent Download Pool**: Full concurrent download pool (up to 5 concurrent for photos/files, up to 3 for audio/video playlists) with safe rate-limit pacing.

### Changed

- **Scraper Engine Architecture**: Removed binary encryption and obfuscation overhead in favor of plain bundled JavaScript (`bundle.js`) compiled via esbuild, while preserving OTA hot-patching.
- **Spotify Engine Provider**: Migrated Server 2 (SoundLoaders) to the active `spotimate.app` backend with multipart token authentication and automatic fallback to SpotiDown.
- **Legacy Toast Purge**: Removed obsolete floating progress toast DOM elements and CSS in favor of the new download bubble manager.

### Fixed

- **Threads Downloader**: Resolved payload serialization mismatch on Android native bridges, added `Origin` headers, and preserved direct `acxcdn.com` streaming to prevent Instagram 403 Forbidden errors.
- **YTMP3 Downloader**: Separated format conversions into sequential calls to avoid single-use signature expiration, added cache-busting queries, and handled conversion redirect loops.
- **Bandcamp Downloader**: Migrated to dynamic `/get/token` API and standard multipart form submissions.
- **Multi-Photo Overwrite Collision**: Appended slide index (`_${photoIdx}`) to filenames and unique temp file names (`.tmp`) to prevent file overwrite collisions during 1-by-1 downloads.
- **History Multi-Photo Previews**: Fixed duplicate slide preview in History modal where Image 1 was mistakenly repeated across all slide previews.
- **History Card Thumbnails**: Fixed broken thumbnail icons on History cards for downloaded multi-photo sets via Capacitor URI mapping.
- **Offline History Playback**: Enforced strictly offline media playback, suppressing remote network fallback and remote poster requests when viewing downloaded items.
- **False Missing File Status**: Guarded `showMissingStatus()` in result modals to prevent false missing warnings on un-downloaded items.
- **Nested Directory Prefix**: Resolved duplicate directory prefixes (`Download/Download/Mori` -> `Download/Mori`) in PDF export and temp file cleanup.

---

## [4.3.3] - 2026-09-20

### Added

- **Over-The-Air (OTA) Scraper Updates**: Hot-patch scrapers dynamically without reinstalling the app.
- **Scraper Core Rollback**: Revert active OTA patches back to the bundled baseline with a confirmation modal.
- **Scraper Version Management**: Live version indicator and manual check button in Settings.
- **Custom Storage Directory**: Select custom download folders across Android (SAF), Desktop (native dialogs), and iOS.
- **Native Folder Opener**: Open saved media locations directly in system file managers (Finder, Explorer, Android Files, and iOS Files app).
- **Android All Files Access**: Optional storage permission for arbitrary directories with real-time status and auto-fallback.
- **Desktop Media Streaming**: Stream and play downloaded media from custom paths in Desktop player.

### Changed

- **Native Security Architecture**: Precompiled native binaries (`morisec.obj`, `libmorisec.a`, `morisec.xcframework`) linked via native FFI across Windows, macOS, and iOS.
- **Deterministic Scraper Versioning**: Engine version now only increments when extractor source logic changes.
- **Safe-Mode Auto Recovery**: Automatically purges invalid patches and falls back to bundled core without crashes.
- **Localization**: Added full translation support across all 9 languages for scraper updates and reset confirmation.

### Fixed

- **Desktop Native Security Verification**: Resolved verification failure on Windows and macOS Tauri.
- **iOS Native Security Verification**: Resolved false-positive security error on iOS via native binary bridge.
- **iOS Video Thumbnails**: Replaced broken placeholders with native AVFoundation extraction and auto-healing for existing history.
- **Android History Quota**: Optimized thumbnail dimensions by ~97% and added auto-recovery pruning to prevent storage quota crashes.
- **Android WebView Decompression**: Resolved deflate-raw decompression errors on older WebViews using an ESM inflate fallback.
- **Desktop Path Resolution**: Fixed duplicate nested directories by preserving leading slashes and expanding tildes (`~`).
- **Douyin Parsing**: Fixed album and slides extraction by resolving final redirect URLs in native bridges (#13).
- **Android Share Overlay**: Fixed syntax error and scope mismatch in history saving.

---

## [4.3.2] - 2026-09-11

### Added

- **History Favorites**: Interactive favorite button with auto-pinning to top of history list and auto-clear protection.
- **History Modal Touch Gestures**: Smooth horizontal touch swipe navigation between downloaded media items.
- **Expanded Localization**: Added 30 new translation keys with 100% key parity across all 9 supported languages.

### Changed

- **Frontend Architecture**: Refactored monolithic codebase into domain-focused modules (i18n, CSS stylesheets, utils, downloader, settings).
- **Scraper Engines Migration**: Upgraded TikTok to TikDownloader (Full HD 1080p, MP3) and Twitter/X to SaveTWT (all resolutions).
- **Settings UX**: Relocated "Max Retry Count" into Storage & Download with dynamic visibility linked to auto-retry toggle.

### Fixed

- **Blank Video Thumbnails**: Switched to dynamic 50% mid-frame extraction to prevent white or blank thumbnails caused by intro fades.
- **Thumbnail Orientation**: Fixed 9:16 vertical video thumbnails incorrectly rotating into landscape orientation.
- **Desktop (Tauri)**: Resolved Cloudflare bot blocking on TikDownloader Server 2 via HTTP/1.1 and automatic curl fallback.
- **Active Slide Sync**: Fixed directory path not updating when switching between video and audio slides in history modal.
- **Video Preview Glitch**: Fixed split or distorted preview frames on high-framerate videos.
- **Share Overlay**: Fixed binary scraper payload loading and security handshake in Android ShareActivity.
- **UI Text Selection**: Disabled unwanted native text selection and long-press context menus on cards and dialogs.

---

## [4.3.1] - 2026-09-05

### Added

- **Visual Customization Engine**: 4 new animated canvas background shapes (total 8 procedural shapes) with real-time brightness and speed sliders.
- **Glassmorphism Levels & Corner Styles**: Added customizable backdrop blur levels and 4 corner radius presets (Sharp, Smooth, Rounded, Pill).
- **Sound Packs**: Optional tactile UI sound feedback on interactions.

### Changed

- **Security Hardening**: Replaced plain-text client scraper scripts with precompiled native binary bridge (`scrapers.bin`) backed by native Android OkHttp network layer.
- **Media Type Standardization**: Unified media typing and stream representation across all 14 scrapers.

### Fixed

- **Playlist & Batch Downloads**: Fixed progress toast desync and race conditions during multi-item downloads.
- **Filename Sanitization**: Resolved Android `EACCES`/`ENOENT` file path errors caused by special Unicode characters or oversized post titles.
- **iOS Local Media**: Resolved WKWebView local media file URI playback in MoriPlayer.
- **Scrapers**: Fixed YouTube Shorts extraction and Facebook audio streaming.
- **Twitter & Spotify**: Fixed video download streams and improved media gallery indexing.
- **Desktop (Tauri)**: Fixed crash on rapid sequential downloads and corrected Unicode preview rendering.

---

## [4.3.0] - 2026-08-31

### Added

- **Procedural Canvas Backgrounds**: Live dynamic geometric background animations with zero CPU overhead.
- **New Languages & RTL**: Added Arabic (with full Right-to-Left layout support), Russian, Tagalog, and Hindi.
- **Download Controls**: Added interactive **Cancel Download** button during active scraping or fetching.
- **Analytics & Diagnostics**: Download statistics dashboard card tracking completed items, active streams, and estimated bandwidth.
- **Network Suite Enhancements**: Added custom retry limits (1–5x), DNS over HTTPS (DoH) toggling, and configurable toast durations.
- **Storage & File Conflict Rules**: Configurable duplicate file handling (**Auto-rename**, **Overwrite**, **Skip**) and concurrent download slot limiter.
- **Accessibility**: Added adjustable app font sizing, animation speed presets, and compact mode.
- **Android Foreground Service**: Background download service notification preventing OS process kills on large video files.

### Fixed

- **Desktop UI**: Adjusted macOS/Windows bottom navigation bar safe area padding and resolved PIN entry keyboard focus.
- **CVE Patches**: Resolved upstream dependency vulnerabilities (`CVE-2026-13697` in Undici, `CVE-2026-13149` in Brace-Expansion).

---

## [4.2.4] - 2026-08-27

### Added

- **One-Click Playlist & Album Download**: Added "Download All" action for multi-track albums and playlists.

### Changed

- **RedNote (Xiaohongshu)**: Upgraded scraper parsing logic and updated Chrome User-Agent header constants.

### Fixed

- **Security & Stability**: Hardened auth modal from freeze bugs, added batch limits, sanitization against XSS in scraped metadata, and auto-fallback for failed storage calculations.

---

## [4.2.3] - 2026-08-24

### Added

- **Android Quick Save Overlay (`ShareActivity`)**: Direct download overlay dialog accessible straight from the Android native Share Sheet without opening the main app window.
- **Spotify Link Resolution**: Added seamless parsing for Spotify track, album, and playlist URLs.
- **YouTube Playlist Support**: Added multi-track playlist link parsing.
- **Multi-Language UI Expansion**: Added localized string keys across result dialogs and share activity.

### Fixed

- Upstream vulnerability patch (`CVE-2026-59873` in tar).

---

## [4.2.2] - 2026-08-21

### Added

- **Apple Music Support**: Full playlist and album track extraction.
- **Modular Internal Architecture**: Decoupled UI logic, scraper bridges, and download modules for enhanced maintainability.

### Fixed

- Optimized native Android feature bridges and reduced bundle footprint.

---

## [4.2.1] - 2026-08-16

### Added

- **PIN Lock Authentication**: Added 4-digit numeric PIN fallback alongside native Biometrics (Fingerprint / Face ID).
- **Batch Download Manager**: Initial multi-item download queue system.
- **macOS & Android Documentation**: Added troubleshooting steps for macOS Gatekeeper and Android Play Protect.

### Fixed

- Fixed audio player stopping when the screen locks or app moves to the background on Android.
- Refined Settings layout and tactile interactions.

---

## [4.2.0] - 2026-08-01

### Added

- **Desktop Support (macOS & Windows)**: Powered by Tauri with native Rust binary helpers (`tauri_fetch_bytes`, `tauri_save_bytes_file`).
- **External URL Handling**: Native browser opener (`tauri_open_url`) for documentation, bug reports, and GitHub repository links in default browsers.
- **Smart Update Checker**: Semver version comparison (`isNewerVersion`) preventing redundant update prompts when app is up-to-date.
- **Desktop PDF Gallery Export**: Direct export of scraped photo sets into `~/Downloads/Mori`.
- **Standardized Filename Templates**: Streamlined filename options ("Title Only" set as default).

### Fixed

- **Pixiv Ugoira WKWebView**: Fixed video preview by forcing high-resolution thumbnail sequence rendering over unsupported WKWebView video streams.
- **macOS Update Parsing**: Fixed `res.data` fallback for `tauri_http_request`.
- **PDF Generator**: Fixed missing `CHROME_UA` import in `ui.js`.
- **Player Fallback**: Added video player image thumbnail fallback on media load errors.
- **WhatsApp Bug Report**: Routed link through `openExternalUrl` to prevent Desktop WKWebView pop-up blocks.
- **Desktop Environment Filtering**: Hid mobile-only settings (Biometrics, Haptics) on macOS and Windows.

---

## [4.1.0] - 2026-07-25

### Added

- **Modular Scraper Suite**: Decoupled scrapers into 14 isolated platform-specific modules.
- **Domain Manager Modules**: Dedicated managers for auth, history, settings, and downloads.
- **Clean Subdirectory Structure**: Organized codebase into `vendor/`, `components/`, `i18n/`, and `utils/`.
- **Centralized HTTP Engine**: Auto-retry (3x) with exponential backoff and Anti-403 header protection.
- **Monotonic Progress Toast**: Smooth percentage tracking for media downloads with silent recovery and responsive overflow guards.
- **Hardware Back Button**: Added double-tap exit guard for Android.
- **Scraper Engine Status Page**: Added status indicator and diagnostic overview in Settings.
- **IPA Build Support**: Added iOS IPA build configuration for sideloading.

### Fixed

- Fixed Douyin multi-image photo slideshow parsing.
- Fixed `content://` URI bug in local file playback.
- Restored Android WebView autoplay in `MainActivity.java`.
- Enhanced canvas and memory resource cleanup on navigation.
- Fixed RedNote `xhslink.cn` redirect handling.

---

## [4.0.0] - 2026-07-21

### Added

- **iOS Platform Support**: Added full Xcode project structure, native Capacitor plugins, and platform-agnostic file system handling via `@capacitor/filesystem`.
- **5-Tier Settings Hierarchy**: Restructured all settings into 5 sub-pages (General, Storage & Download, Look & Feel, Network & Performance, Advanced).
- **Network & Performance Diagnostics**: Added Preferred Server selection, User-Agent switcher, request timeouts, Anti-403 header guard, cellular data warning, SSL error bypassing, Data Saver mode, and interactive latency ping tool.
- **Tactile Haptic Feedback**: Integrated native `@capacitor/haptics` with fallback direct motor vibration across all interactive UI elements.
- **Hardened Biometric Privacy Lock**: Upgraded biometric protection to cover History & Settings with real-time state sync and automatic background re-locking.
- **Keep Screen Awake**: Integrated Web Screen Wake Lock API.
- **Startup Update Checker**: Auto-check GitHub Releases API on launch.
- **Download Completion Sound**: Added Web Audio API triangle-wave bell chime feedback upon successful download.
- **Native Save to Gallery**: Integrated `@capacitor-community/media` to automatically save downloaded media directly to iOS Camera Roll and Android Gallery.
- **Scheduled Backups & Auto-Purge**: Added configurable automated data backups and retention periods (Off, 1, 7, 30, 90 Days).

### Fixed

- Fixed SnapTik API Object-URL data structure changes and added defensive `parseJsonResponse` error handling.
- Resolved WKWebView local file path resolution via `Filesystem.getUri()` and `Capacitor.convertFileSrc()`.
- Expanded history item deletion touch target (32px x 32px) for improved mobile usability.

---

## [3.9.0] - 2026-07-20

### Added

- **Bilibili Overhaul**:
  - Added manual HTML redirect parsing for `bili.im` and `b23.tv` short URLs.
  - Resolved season-only URLs (`/play/sid`) to episode IDs via Bilibili OGV episodes API.
  - Upgraded to Bilibili OGV v2 API for multi-resolution streams (144p–480p) and high-bitrate audio.
  - Injected Referer headers on DASH URLs to fix 403 Forbidden corruptions.
- **Pixiv Ugoira Extraction Engine**:
  - Implemented login-independent detection using `meta-preload-data` and `ugoira_meta` API.
  - Added live animated GIF previews for Ugoira artworks in player UI.
  - Supported export formats: MP4, GIF, and ZIP (full frame archive).
  - Integrated `CapacitorHttp` Blob downloader with Referer routing to bypass CDN hotlink protection.
- **Dual-Scraper Server Architecture**:
  - YouTube: Server 1 (`ytmp3.gg`) & Server 2 (`ytmp3.mobi`)
  - TikTok: Server 1 (`TikTokIO`) & Server 2 (`SnapTik`)
  - Instagram: Server 1 (`Indown`) & Server 2 (`DownReels`)
  - Twitter/X: Server 1 (`Tweeload`) & Server 2 (`TVD`)
  - Spotify: Server 1 (`SpotiDown`) & Server 2 (`SpotMate`)

### Fixed

- Enhanced filename sanitization: Stripped `#`, `%`, `&`, and special symbols to prevent Android `EACCES`/`ENOENT` errors.
- Enforced 60-character title limit and stripped non-standard Unicode characters to prevent filesystem path overflow.

---

## [3.8.0] - 2026-07-18

### Added

- Douyin photo slideshow support (`aweme_type 2`, swipeable gallery).

### Changed

- TikTok scraper migrated from SnapTik to TikTokIO (regex parsing without DOM overhead).
- Consolidated User-Agent header constants across all requests (`CHROME_UA`).

### Fixed

- Cleaned Instagram query parameters before scraping.
- Added Douyin thumbnail fallback on CDN timeout.
- Stripped TikTok URL tracking parameters automatically.

---

## [3.7.0] - 2026-07-18

### Added

- Added support for Bilibili, Douyin, and RedNote (Xiaohongshu).
- Implemented DASH video + audio stream extraction for Bilibili (Mainland & International).
- Added direct router data parsing for Douyin (Watermarked & No-Watermark).
- Added RedNote media extraction using seekin.ai server download action.

### Fixed

- Resolved infinite loading on Bilibili, Douyin, and RedNote previews:
  - Bilibili: Converted to static image preview to prevent player overhead.
  - Douyin: Configured to play directly from CDN watermark stream to prevent 302 redirect header-stripping.
  - RedNote: Implemented native 3MB chunk download via `CapacitorHttp` with local Object URL generation.

---

## [3.6.0] - 2026-07-16

### Added

- Update Checker: Switched from Gist to GitHub Releases API with auto-check popup.
- SEO & Metadata: Added OpenGraph, meta tags, and favicon.

### Changed

- Instagram: Bypassed Cloudflare 403 via custom User-Agent and headers.
- Pixiv: Migrated fallback to `pixiv.re` with binary search via `CapacitorHttp`.

### Fixed

- Cleaned up player window listeners on slide unmount to prevent memory leaks.
- Removed double toast on auto-paste and forced single-row toast layout.
- Completed Japanese (JA) localized strings and removed hardcoded locale formats.
- Dropped unused `axios` dependency and duplicate CSS rules.

---

## [3.5.0] - 2026-05-16

### Added

- Glassmorphism Dropdowns: Premium theme-aware selectors with blur effects and larger touch targets.
- Quick Settings Dashboard: Grid layout for instant toggle access (Dark Mode, Incognito, etc.).
- Dynamic Color Accents: Full UI accent adaptation with dynamic theming.
- Reactive Auto-Loop and Auto-Play media logic.
- Adaptive toast notifications with text wrapping.

### Changed

- Reorganized settings hierarchy: Moved "App Font" into General section.
- Enhanced platform icons for Facebook, Pinterest, and Developer section.

---

## [3.4.0] - 2026-05-15

### Added

- **Biometric Privacy Lock**: Native Fingerprint / Face ID protection for download history.
- **Export & Import Data**: Full portability via JSON backup and restore.
- **Auto-Clear History**: Automated purge of history entries older than 30 days.
- **Biometric Security Verification**: Authentication required to disable Privacy Lock.
- **Onboarding Guide**: Interactive icon-based startup guide with "Don't show again" option.
- **Offline Badge**: Smart local detection displaying 'OFFLINE' badge for downloaded files.
- **Smart Path Presets**: Interactive chips for quick storage location setup.
- **Configurable Auto-Paste**: Toggleable clipboard detection on app resume with shared-link safety priority.

### Fixed

- SnapSave & Facebook: Added async polling for high-quality render tokens.
- Unified image loading engine with proxy & `CapacitorHttp` fallbacks.
- History-aware cache cleanup protecting active thumbnails during cache wipes.
- Fixed UI layout clipping and navigation z-index stacking.

---

## [3.3.0] - 2026-05-14

### Added

- **Dual-Path Storage**: Separate folder configurations for Video and Music downloads.
- **Storage Path Presets**: Tactile chips and 1-tap reset feature for quick storage setup.
- **Privacy Pro Suite**: Incognito Mode (no history saved) and Data Saver (disable thumbnails).
- **Smart Storage**: 50MB auto-clear cache threshold and automated filename cleanup.
- **Help & Support Center**: Modernized in-app support documentation.

### Changed

- Refreshed UI aesthetics with minimalist folder icons and 4px tactile drop shadows.

---

## [3.2.0] - 2026-05-13

### Changed

- **Migration to Pure Standalone**: Removed redundant `/scrapers` backend folder and `server.js`.
- **Client-Side Scraping**: App runs 100% locally via `CapacitorHttp`, eliminating server hosting dependency.

### Fixed

- **Automatic Cache Cleanup**: Implemented physical file deletion for cached thumbnails when items are removed from history.
- **Gallery Visibility Fix**: Added unique filename tags (`_VIDEO_`/`_MP3_`) and uppercase extensions (`.MP4`) for Android Media Scanner recognition.
- Added User-Agent and Referer headers for YouTube and Twitter downloads to prevent corrupted downloads.
- Fixed modal slider navigation button alignments and centered slide indicators.

---

## [3.1.0] - 2026-05-13

### Added

- **Bandcamp Support**: High-quality audio and metadata extraction.
- **Pixiv Support**: Automatic Ugoira animation to MP4 conversion.
- **PDF Gallery Export**: Client-side PDF generation using `pdf-lib` with parallel downloads and fast base64 encoding.
- **Hybrid Mode PDF**: Support for mixed photo and video posts.
- **TikTok Live Photos & Slideshows**: Enhanced preview detection and multi-photo parsing.
- **Full Localization**: 100% i18n localization across all UI labels and toasts (EN, ID, JA).

### Fixed

- Fixed redundant toast notifications on Android 13+.
- Filtered external logos and site assets from Instagram thumbnail previews.
- Unified all export paths into `Download/Mori`.

---

## [3.0.0] - 2026-05-12

### Added

- **MoriPlayer**: Custom-built media player engine with double-tap seeking and smart gesture controls.
- **Native Gesture Navigation**: Fluid swipe gestures to switch between Home, History, and Settings.
- **Music UI**: Vertical stacking layout with thumbnail display in History modal.
- **Interactive Tactility**: Interactive shadow animations on supported platform chips.

### Changed

- **Modular ES6 Architecture**: Refactored monolithic `script.js` into modular files (`ui.js`, `scrapers.js`, `utils.js`, `i18n.js`).
- Improved filename generator with sanitized titles and spaces for readability.
- Renamed "Configure" to "Analyze" for improved UX clarity.

### Fixed

- Added second-pass URL resolver for YouTube `ytdown` proxy links.
- Implemented network reconnection handling with "Connection lost" alerts.
- Updated "Wipe All Data" to perform recursive directory cleanup.

---

## [2.0.0] - 2026-05-11

### Added

- **Expanded Platforms**: Added support for SoundCloud, Threads, Facebook, Apple Music, and Pinterest.
- **Mocha & Cream Theme**: Aesthetic color palette with soft contrast.
- **Multi-Language Support**: Initial localization for English, Indonesian, and Japanese.
- **Android Share Intent**: Support for receiving URLs directly from the system share sheet.

---

## [1.5.0] - 2026-05-10

### Added

- **Platform Expansion**: Added support for Twitter/X and Spotify.
- **Enhanced Sharing**: Improved share capabilities and cookie handling.

---

## [1.0.0] - 2026-05-10

### Added

- **Initial Release**: Minimalist cross-platform media downloader.
- **Internal History Management**: On-device history tracking with thumbnail previews.
- **Clipboard Auto-Detection**: Instant auto-paste and scrape when valid URL is detected on clipboard.
- **Core Platforms**: YouTube, TikTok, and Instagram media extraction.

---

Developed with ❤️ by coflyn.  
GitHub: https://github.com/coflyn  
Instagram: @\_coflyn
