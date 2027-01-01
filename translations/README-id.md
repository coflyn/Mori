<p align="center">
  <img src="../assets/icon.png" width="128" alt="Logo Mori">
</p>

<h1 align="center">Mori</h1>
<p align="center"><em>Download media apa saja, dari mana saja.</em></p>
<p align="center"><a href="../README.md">English</a> · <a href="README-zh-CN.md">简体中文</a> · <strong>Bahasa Indonesia</strong> · <a href="README-es.md">Español</a></p>

<p align="center">
  <img src="https://shieldcn.dev/badge/Version-v4.10.1.svg" alt="Version">
  <a href="https://www.npmjs.com/package/@coflyn/mori"><img src="https://shieldcn.dev/npm/@coflyn/mori.svg" alt="NPM Version"></a>
  <img src="https://shieldcn.dev/github/downloads/coflyn/Mori.svg" alt="Downloads">
  <img src="https://shieldcn.dev/github/stars/coflyn/Mori.svg" alt="Stars">
  <img src="https://shieldcn.dev/github/license/coflyn/Mori.svg" alt="License">
  <img src="https://shieldcn.dev/badge/Platform-Android%20%7C%20iOS%20%7C%20CLI.svg" alt="Platform">
  <a href="https://whatsapp.com/channel/0029VbDXoqs6mYPSVp4UcT2A"><img src="https://shieldcn.dev/badge/WhatsApp-Channel.svg?icon=whatsapp" alt="Saluran WhatsApp"></a>
</p>

<div align="center">

Download video, foto, dan audio dari 18 platform tanpa watermark, tanpa login akun, dan tanpa pelacak. Dilengkapi berbagai tools media bawaan dan semuanya jalan langsung di perangkat kamu.

</div>

## Tangkapan Layar

<p align="center">
  <img src="../assets/preview-1.webp" width="49%" alt="Mori preview 1">
  <img src="../assets/preview-2.webp" width="49%" alt="Mori preview 2">
</p>
<p align="center">
  <img src="../assets/preview-3.webp" width="49%" alt="Mori preview 3">
  <img src="../assets/preview-4.webp" width="49%" alt="Mori preview 4">
</p>
<p align="center">
  <img src="../assets/preview-5.webp" width="49%" alt="Mori preview 5">
  <img src="../assets/preview-6.webp" width="49%" alt="Mori preview 6">
</p>
<p align="center">
  <img src="../assets/preview-7.webp" width="49%" alt="Mori preview 7">
  <img src="../assets/preview-8.webp" width="49%" alt="Mori preview 8">
</p>
<p align="center">
  <img src="../assets/preview-9.webp" width="49%" alt="Mori preview 9">
  <img src="../assets/preview-10.webp" width="49%" alt="Mori preview 10">
</p>
<p align="center">
  <img src="../assets/preview-11.webp" width="49%" alt="Mori preview 11">
  <img src="../assets/preview-12.webp" width="49%" alt="Mori preview 12">
</p>
<p align="center">
  <img src="../assets/preview-13.webp" width="49%" alt="Mori preview 13">
  <img src="../assets/preview-14.webp" width="49%" alt="Mori preview 14">
</p>

---

## Daftar Isi

1. [Cara Pakai](#cara-pakai)
2. [Download dan Instalasi](#download-dan-instalasi)
3. [Mori CLI (Terminal)](#mori-cli-terminal)
4. [Fitur](#fitur)
5. [Tools Bawaan](#tools-bawaan)
6. [Platform yang Didukung](#platform-yang-didukung)
7. [Buat Developer & Build Sendiri](#buat-developer--build-sendiri)
8. [Arsitektur Scraper](#arsitektur-scraper)
9. [Disclaimer](#disclaimer)
10. [Lisensi](#lisensi)

---

## Cara Pakai

Download media cuma butuh 3 langkah:

1. Salin link video, foto, atau lagu dari aplikasi medsos mana saja yang didukung.
2. Buka Mori. Aplikasi bakal otomatis mendeteksi link dari clipboard, atau tap tombol **Paste** (kanan bawah) lalu **Analyze**. Di Android, kamu juga bisa langsung klik tombol **Share** di postingan lalu pilih **Mori**.
3. Pilih resolusi atau format yang dimau, lalu klik **Download**. File langsung tersimpan di galeri atau folder musik HP kamu.

## Download dan Instalasi

File instalasi resmi tersedia di [GitHub Releases](https://github.com/coflyn/Mori/releases) dan [npm](https://www.npmjs.com/package/@coflyn/mori).

| Platform | File / Perintah | Panduan |
| :--- | :--- | :--- |
| <img src="https://cdn.simpleicons.org/android/3DDC84" width="16" /> Android | `Mori v...apk` | [Panduan Instalasi & Play Protect](GUIDE-id.md#instalasi-android--troubleshooting) |
| <img src="https://cdn.simpleicons.org/apple/000000" width="16" /> iOS | `Mori v...ipa` | [Sideload via AltStore / TrollStore](GUIDE-id.md#panduan-sideload-ios) |
| <img src="https://cdn.simpleicons.org/npm/CB3837" width="16" /> CLI (Desktop & Server) | `npx @coflyn/mori`<br>`npm install -g @coflyn/mori` | [Panduan Mori CLI](#mori-cli-terminal) |

> Buat langkah instalasi detail dan solusi kendala, cek [Buku Panduan (GUIDE-id.md)](GUIDE-id.md).

> Catatan: Aplikasi desktop GUI digantikan oleh Mori CLI (`@coflyn/mori`) agar bisa langsung dipanggil lewat terminal dan update lebih gampang tanpa terhambat peringatan keamanan OS.

---

## Mori CLI (Terminal)

Mori juga bisa dijalankan langsung dari terminal desktop:

<p align="center">
  <img src="../assets/cli.webp" width="85%" alt="Pratinjau Mori CLI">
</p>

```bash
# Jalankan langsung tanpa install
npx @coflyn/mori

# Download link langsung
npx @coflyn/mori <URL>

# Download audio saja (MP3)
npx @coflyn/mori <URL> -a

# Gabungkan album foto langsung jadi file PDF
npx @coflyn/mori <URL> -p
```

Atau install global biar bisa dipanggil dari mana saja:

```bash
npm install -g @coflyn/mori
mori
```

Fitur CLI:
- Tampilan interaktif dengan navigasi tombol panah dan slash commands (`/history`, `/play <nomor>`, `/delete <nomor>`, `/config`, `/stats`, `/update`, `/clear`).
- Otomatis cek update versi baru dari npm tiap kali dijalankan.
- Download paralel untuk album foto/carousel lengkap dengan progress bar.
- Update versi CLI langsung lewat `mori --update` atau `/update`.
- Perintah dan opsi lengkapnya bisa dilihat di [Dokumentasi CLI (cli/README.md)](../cli/README.md).

## Fitur

- Download video, foto, dan audio bebas watermark dari 18 platform (TikTok, Instagram, YouTube, Twitter/X, Spotify, Apple Music, SoundCloud, Pinterest, Facebook, Threads, Bandcamp, Pixiv, Bilibili, Douyin, RedNote, Weibo, Reddit, TeraBox).
- Dukungan link cloud drive (Quark, UC, Baidu, Xunlei, 115, 123, Lanzou, Aliyun, dll.): Mori bakal merapikan link dan otomatis menyimpan kode akses (`pwd`).
- Tampilan Home yang simpel: tempel link, lihat hasilnya, ganti judul langsung di tempat, lalu download. Gallery, Tools, dan pengelola download cukup sekali tap dari menu kiri bawah.
- Beragam tools media bawaan: kompresor video, konverter FPS, ekstraktor audio offline, konverter gambar, kompresor PDF, Images to PDF, PDF to Images, live browser sniffer, cek ketersediaan username, dan pencarian adegan anime.
- Update aplikasi APK langsung dari dalam aplikasi via GitHub Releases lengkap dengan changelog lokal.
- Template nama file bebas diatur (`{platform}`, `{date}`, `{time}`, `{quality}`, `{num}`, `{title}`) dengan nomor urut yang rapi.
- Ukuran file tampil di tiap tombol kualitas sebelum download, kalau servernya memberi tahu.
- Pantau progres download real-time: indikator bytes, kecepatan transfer, deteksi download nyangkut, dan status penyimpanan.
- Pengindeksan otomatis ke MediaStore Android biar file langsung muncul di galeri foto atau pemutar musik.
- Bebas pilih folder penyimpanan kustom, termasuk ke kartu memori micro SD eksternal.
- Download satu album dan playlist penuh sekaligus buat Spotify, Apple Music, dan YouTube.
- Download paralel hingga 20 antrean sekaligus untuk album dan carousel foto.
- File di atas 10 MB diunduh lewat 3 koneksi sekaligus dan lanjut lagi setelah koneksi putus, kalau server mendukung.
- Floating download bubble dengan ring progres, daftar yang barisnya terisi sesuai progres, serta tombol jeda, lanjut, dan batal. Download, batch, dan playlist yang dijeda bisa dilanjutkan setelah app ditutup.
- Integrasi menu Share Android (Quick Save) buat ganti nama dan download cepat tanpa harus keluar dari medsos.
- Notifikasi download Android lengkap dengan progres, kecepatan, dan tombol Cancel.
- Mode batch buat antrekan banyak link sekaligus, pilih hasil mana yang mau didownload, dan ulangi hanya link yang gagal.
- Pemutar media bawaan lengkap dengan pencarian linimasa, tap ganda buat maju/mundur, dan kontrol audio.
- Galeri media lokal buat memutar dan menyaring video, musik, foto, dan PDF yang sudah didownload.
- Simpan carousel foto langsung jadi file PDF buat dibaca offline.
- Kunci keamanan tambahan dengan PIN atau sidik jari/Face ID, dengan cakupan yang bisa dipilih (Gallery & History, Gallery saja, atau History saja).
- Riwayat dengan favorit, statistik download, penanda item baru, hapus banyak item sekaligus, dan tombol untuk membersihkan entri yang filenya sudah tidak ada.
- Tema terang dan gelap dengan 8 palet warna (default, mint, olive, rose, ocean, lavender, amber, slate).
- Navbar Klasik dan gaya Kaca Cair (Beta), keduanya opsional.
- Halaman Diagnostics untuk cek kesehatan endpoint semua scraper beserta laporan yang bisa disalin.
- Download tetap jalan di latar belakang (background) dengan proteksi wake-lock.
- Tersedia dalam 11 bahasa (Inggris, Indonesia, Jepang, Korea, Mandarin Sederhana, Arab & Kurdi dengan tata letak RTL, Rusia, Tagalog, Hindi, Spanyol).
- Berjalan 100% lokal di perangkat kamu tanpa akun, iklan, ataupun pelacak.

---

## Tools Bawaan

Halaman Tools (menu kiri bawah) menyediakan berbagai alat praktis yang berjalan langsung di perangkat kamu:

| Tools | Jenis | Fungsi |
| :--- | :--- | :--- |
| Video Compressor | Utilitas Offline | Memperkecil ukuran video dengan akselerasi perangkat keras, preset kompresi, bitrate/skala kustom, dan opsi buang audio. |
| Media Sniffer | Sniffer Jaringan | Browser khusus dalam aplikasi buat menangkap link stream video, audio, dan HLS (.m3u8) sambil otomatis memblokir iklan dan pelacak. |
| Video to Audio Extractor | Utilitas Offline | Mengambil audio dari video lokal (MP4, MKV, WebM, MOV) dan mengubahnya jadi WAV atau MP3 via Web Audio API. |
| Image Converter & Scaler | Utilitas Offline | Mengonversi dan mengubah ukuran gambar antarformat WebP, JPG, dan PNG lengkap dengan slider kualitas dan resolusi. |
| PDF Document Compressor | Utilitas Offline | Mengecilkan gambar di dalam PDF secara offline memakai pdf-lib. Teksnya tetap bisa dipilih. Ada 3 pilihan preset kompresi. |
| Username Checker | Pencarian | Mengecek ketersediaan username di lebih dari 20 platform sosial media sekaligus. |
| Anime Scene Search | Pencarian | Mencari judul anime, nomor episode, dan menit adegan dari potongan gambar screenshot memakai trace.moe. |
| TikTok Profile Lookup | Pencarian | Melihat informasi akun publik, statistik, jumlah followers, dan download foto profil HD. |
| Images to PDF | Utilitas Offline | Menggabungkan banyak gambar JPG, PNG, atau WebP jadi satu PDF dengan preset Fit dan A4. |
| PDF to Images | Utilitas Offline | Mengubah halaman PDF jadi gambar JPG atau PNG beresolusi tinggi. |
| Video FPS Converter | Utilitas Offline | Mengubah dan menyesuaikan frame rate (FPS) video (15, 24, 30, 60 FPS) dengan akselerasi perangkat keras. |

---

## Platform yang Didukung

| Platform | Domain / Format yang Didukung | Fitur | Mesin Scraper / Penyedia |
| :--- | :--- | :--- | :--- |
| <img src="https://cdn.simpleicons.org/instagram/E4405F" width="16" /> Instagram | `instagram.com` (`/p/`, `/reel/`, `/stories/`) | Reels / Stories / Foto | Ekstraktor Embed langsung, InDown (`indown.net`) & SnapSave (`snapsave.app`) |
| <img src="https://cdn.simpleicons.org/tiktok/000000" width="16" /> TikTok | `tiktok.com`, `vt.tiktok.com` | Video (Tanpa WM) / Slide Foto / Live Photo | TikDownloader (`tikdownloader.io`) & TikTokIO (`tiktokio.com`), TikWM (`tikwm.com`) untuk post foto |
| <img src="https://cdn.simpleicons.org/youtube/FF0000" width="16" /> YouTube | `youtube.com`, `youtu.be`, `music.youtube.com` | Playlist / Album / MP4 / MP3 | Ytmp3.gg (`media.ytmp3.gg`) & Ytmp3s.sc (`ytmp3s.sc`) |
| <img src="https://cdn.simpleicons.org/x/000000" width="16" /> Twitter (X) | `twitter.com`, `x.com` | Video HD / GIF | TwitterVideoDownloader (`twittervideodownloader.com`) & SaveTWT (`savetwt.com`) |
| <img src="https://cdn.simpleicons.org/spotify/1DB954" width="16" /> Spotify | `open.spotify.com` (`track`, `album`, `playlist`, `/s/`) | Playlist / Album / Lagu MP3 | SpotiDown (`spotidown.app`) & SoundLoaders (`spotimate.app`) |
| <img src="https://cdn.simpleicons.org/applemusic/FA243C" width="16" /> Apple Music | `music.apple.com` | Album / Playlist / Lagu MP3 | AplMate (`aplmate.com`) |
| <img src="https://cdn.simpleicons.org/soundcloud/FF5500" width="16" /> SoundCloud | `soundcloud.com`, `on.soundcloud.com` | Lagu / MP3 / Audio HLS | API SoundCloud langsung (`api-v2.soundcloud.com`, `client_id` dinamis) |
| <img src="https://cdn.simpleicons.org/pinterest/E60023" width="16" /> Pinterest | `pinterest.com`, `pin.it` | Video / Gambar HD | Parser langsung `pinimg.com` & PinDown (`pindown.io`) |
| <img src="https://cdn.simpleicons.org/facebook/1877F2" width="16" /> Facebook | `facebook.com`, `fb.watch` | Reels / Video sampai 1080p | SnapSave (`snapsave.app`) |
| <img src="https://cdn.simpleicons.org/xiaohongshu/FF2442" width="16" /> RedNote | `xiaohongshu.com`, `xhslink.com`, `xhslink.cn`, `rednote.com` | Foto HD / Video | Ekstraktor langsung SSR `__INITIAL_STATE__` |
| <img src="https://cdn.simpleicons.org/sinaweibo/E6162D" width="16" /> Weibo | `weibo.com`, `weibo.cn`, `m.weibo.cn`, `/tv/show/` | Video / Multi-Foto | API `m.weibo.cn` langsung & Weibo TV (`h5.video.weibo.com`) |
| <img src="https://cdn.simpleicons.org/threads/000000" width="16" /> Threads | `threads.com` | Video / Carousel Foto | Threadster (`threadster.app`) |
| <img src="https://cdn.simpleicons.org/bilibili/00A1D6" width="16" /> Bilibili | `bilibili.com`, `b23.tv`, `bili.im`, `bilibili.tv` | Video / Audio (DASH 1080p) | Web API Bilibili (`api.bilibili.com` & `api.bilibili.tv`) & Wbi Resolver |
| <img src="https://cdn.simpleicons.org/pixiv/0096FA" width="16" /> Pixiv | `pixiv.net` (`artworks`) | Galeri / Ugoira ke MP4 | AJAX API Pixiv & Konverter Ugoira Zip-ke-MP4 |
| <img src="https://cdn.simpleicons.org/tiktok/000000" width="16" /> Douyin | `douyin.com`, `v.douyin.com` | Video (Tanpa WM) / Foto | API langsung `iesdouyin.com` & Multi-Marker SSR Resolver |
| <img src="https://cdn.simpleicons.org/bandcamp/1DA1F2" width="16" /> Bandcamp | `*.bandcamp.com` | Lagu / Album / MP3 | Ekstraktor langsung `data-tralbum` & BandcampDownloader (`bandcampdownloader.app`) |
| <img src="https://cdn.simpleicons.org/reddit/FF4500" width="16" /> Reddit | `reddit.com`, `redd.it` | Video HD (Audio) / Foto | Reddit embed (`embed.reddit.com`), RapidSave sebagai cadangan |
| <img src="https://cdn.simpleicons.org/box/0061D5" width="16" /> TeraBox | `terabox.com`, `teraboxapp.com`, `1024tera.com`, `teraboxlink` | File Langsung / Stream (m3u8) | Sechno (`sechno.com`) |

---

## Buat Developer & Build Sendiri

Kalau kamu mau setup environment koding, bantu terjemahan bahasa, atau build aplikasinya sendiri:

- Baca [CONTRIBUTING.md](../CONTRIBUTING.md) buat panduan setup dan langkah kompilasi untuk Android dan iOS.
- Baca [CHANGELOG.md](../CHANGELOG.md) buat catatan riwayat rilis.

---

## Arsitektur Scraper

Semua scraper dibundel ke file `public/js/scrapers/bundle.js` memakai esbuild dalam format IIFE yang mencakup mesin untuk 18 platform.

- Bundle scraper otomatis diperbarui lewat rilis reguler di GitHub Releases.
- Tampilan UI, bridge native, dan wrapper scraper bersifat open source di bawah lisensi GPL-3.0.
- Perbaikan atau penambahan scraper platform baru bisa diajukan dengan mengikuti panduan di [CONTRIBUTING.md](../CONTRIBUTING.md).

---

## Disclaimer

- **Penggunaan pribadi dan edukasi**: Mori ditujukan untuk arsip media pribadi dan riset. Pengguna bertanggung jawab penuh untuk mematuhi hak cipta dan ketentuan layanan dari masing-masing platform.
- **Bukan penyedia hosting file**: Mori tidak menyimpan atau mendistribusikan ulang file media apa pun di server luar. Semua download ditarik langsung dari penyedia asli ke perangkat pengguna.
- **Layanan pihak ketiga**: Mori mengambil data dari endpoint web publik. Jika kamu pemilik layanan terkait dan ingin endpoint dihapus, silakan buka GitHub Issue atau hubungi riazrepo@gmail.com.

---

## Lisensi

Mori dilisensikan di bawah [GNU General Public License v3.0 (GPL-3.0)](../LICENSE).

- Siapa pun yang memodifikasi atau mendistribusikan ulang software ini wajib menyertakan kode sumber lengkap di bawah lisensi GPL-3.0.
- Dilarang menjual ulang secara komersial, mengganti branding tanpa izin, atau mendistribusikan build tertutup (closed-source) tanpa mematuhi ketentuan GPL-3.0.
- Nama dan logo Mori adalah hak cipta pembuat aslinya. Proyek turunan wajib memakai branding yang berbeda.

---

## Riwayat Bintang

<p align="center">
  <a href="https://star-history.com/#coflyn/Mori&Date">
    <img src="https://api.star-history.com/svg?repos=coflyn/Mori&type=Date" alt="Star History Chart" width="100%" />
  </a>
</p>

---

Dibuat oleh coflyn.  
Saluran WhatsApp: https://whatsapp.com/channel/0029VbDXoqs6mYPSVp4UcT2A  
GitHub: https://github.com/coflyn  
Instagram: @\_coflyn
