<p align="center">
  <img src="../assets/icon.png" width="128" alt="Mori Logo">
</p>

<h1 align="center">Mori</h1>
<p align="center"><em>随处保存，想下就下。</em></p>
<p align="center"><a href="../README.md">English</a> · <strong>简体中文</strong> · <a href="README-id.md">Bahasa Indonesia</a> · <a href="README-es.md">Español</a></p>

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

从 18 个平台保存视频、图片和音频，并自带媒体工具。无水印、无需账号、无追踪。全部在你的设备本地运行。

</div>

## 截图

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

## 目录

1. [怎么用](#怎么用)
2. [下载与安装](#下载与安装)
3. [Mori CLI（终端）](#mori-cli终端)
4. [功能](#功能)
5. [内置工具](#内置工具)
6. [支持的平台与解析引擎](#支持的平台与解析引擎)
7. [开发者与源码构建](#开发者与源码构建)
8. [解析器架构](#解析器架构)
9. [免责声明](#免责声明)
10. [许可证](#许可证)

---

## 怎么用

三步保存媒体：

1. 从任意支持的应用复制视频、图片或音乐链接。
2. 打开 Mori。应用会自动读取剪贴板，也可以点右下角的“粘贴”按钮再点“解析”。在 Android 上，也可以在帖子里点分享，然后选择 Mori。
3. 选择清晰度或格式，点下载。文件会直接保存到相册或音乐文件夹。

## 下载与安装

预编译包发布在 [GitHub Releases](https://github.com/coflyn/Mori/releases) 和 [npm](https://www.npmjs.com/package/@coflyn/mori)。

| 平台 | 安装包 | 说明 |
| :--- | :--- | :--- |
| <img src="https://cdn.simpleicons.org/android/3DDC84" width="16" /> Android | `Mori v...apk` | [安装与 Play 保护排查](GUIDE-zh-CN.md#android) |
| <img src="https://cdn.simpleicons.org/apple/000000" width="16" /> iOS | `Mori v...ipa` | [AltStore / TrollStore 侧载](GUIDE-zh-CN.md#ios) |
| <img src="https://cdn.simpleicons.org/npm/CB3837" width="16" /> CLI（桌面与服务器） | `npx @coflyn/mori`<br>`npm install -g @coflyn/mori` | [Mori CLI](#mori-cli终端) |

安装步骤和排查见 [使用指南（GUIDE-zh-CN.md）](GUIDE-zh-CN.md)。

独立桌面图形界面已改为 Mori CLI（`@coflyn/mori`），可直接在终端使用，更新时也不再弹出系统安全提示。

---

## Mori CLI（终端）

Mori 也可以直接在终端里运行：

<p align="center">
  <img src="../assets/cli.webp" width="85%" alt="Mori CLI Preview">
</p>

```bash
# 不安装，直接运行
npx @coflyn/mori

# 直接下载某个链接
npx @coflyn/mori <URL>

# 只下载音频（MP3）
npx @coflyn/mori <URL> -a

# 把相册直接合成 PDF
npx @coflyn/mori <URL> -p
```

或全局安装：

```bash
npm install -g @coflyn/mori
mori
```

CLI 功能：

- 交互式终端提示，方向键导航，以及斜杠命令（`/history`、`/play <num>`、`/delete <num>`、`/config`、`/stats`、`/update`、`/clear`）。
- 启动时自动检查版本，npm 上有新版本时会提示。
- 相册和图集支持并发下载，并在原地显示进度条。
- 在 CLI 内更新：`mori --update` 或 `/update`。
- 完整命令和参数见 [CLI 文档（cli/README.md）](../cli/README.md)。

## 功能

- 从 18 个平台下载无水印视频、图片和音频（TikTok、Instagram、YouTube、Twitter/X、Spotify、Apple Music、SoundCloud、Pinterest、Facebook、Threads、Bandcamp、Pixiv、Bilibili、抖音、小红书、微博、Reddit、TeraBox）。
- 粘贴夸克、UC、百度、迅雷、115、123、蓝奏、阿里云盘等中文分享文案时，会抽出链接并保留提取码。这些网盘暂时还不能直接下载。
- 简洁的首页：粘贴链接、预览结果、直接改标题，然后下载；图库、工具和下载管理都在左下角菜单里，一点即达。
- 内置媒体工具：视频压缩、帧率转换、离线音频提取、图片转换、PDF 压缩、图片转 PDF、PDF 转图片、浏览器流嗅探、链接解析、用户名可用性检查、动画场景搜索。
- 应用内通过 GitHub Releases 直接更新 APK，更新日志随界面语言显示。
- 自定义文件名模板，可用 `{platform}`、`{date}`、`{time}`、`{quality}`、`{num}`、`{title}`，每个平台单独记住连续编号。
- 下载前，每个画质按钮会显示文件大小（服务器提供时）。
- 实时下载进度：字节计数、传输速度、卡住检测、存储写入状态。
- 自动写入 MediaStore，新文件会立刻出现在系统相册和音乐应用里。
- 自定义下载目录，包括外置 SD 卡。
- 支持 Spotify、Apple Music、YouTube 的整张专辑和播放列表。
- 相册和图集最多 20 路并行下载。
- 服务器支持时，超过 10 MB 的文件会用 3 个连接同时下载，断线后可继续。
- 悬浮下载气泡：总进度环、随进度填充的任务列表，可暂停、继续和取消。暂停的下载、批量任务和播放列表在关闭应用后仍可继续。
- Android 分享菜单集成（Quick Save），不用打开主界面也能重命名和下载。
- Android 下载通知，显示进度和速度，并可直接取消。
- 批量下载，一次排队多个链接，可勾选要下载的结果，并只重试失败的链接。
- 内置播放器：时间轴拖动、双击快进、音频控制。
- 本地媒体库，可浏览和筛选已保存的视频、音乐、图片和 PDF。
- 图片轮播可导出为 PDF，方便离线阅读。
- 可选 PIN 和生物识别锁，可选择锁定范围（图库和历史、仅图库或仅历史）。
- 历史记录支持收藏、下载统计、新记录提示、多选删除，以及清理文件已不存在的记录。
- 浅色和深色主题，8 种配色（default、mint、olive、rose、ocean、lavender、amber、slate）。
- 可选的经典导航栏和液态玻璃（测试版）样式。
- 诊断页面：检查所有解析接口的状态，并可复制诊断报告。
- 后台下载，并支持保持唤醒。
- 11 种语言（英语、印尼语、日语、韩语、简体中文、带 RTL 的阿拉伯语和库尔德语、俄语、他加禄语、印地语、西班牙语）。
- 全程在设备上运行，无账号、无广告、无追踪。

---

## 内置工具

工具页（左下角菜单）提供在本机运行的实用功能：

| 工具 | 类型 | 说明 |
| :--- | :--- | :--- |
| 视频压缩器 | 离线工具 | 利用硬件加速压缩本地视频，提供多档预设、自定义码率/缩放以及音频剥离选项。 |
| 媒体嗅探 | 网络嗅探 | 应用内浏览器拦截视频、音频和 HLS（.m3u8）流，并拦截广告与追踪。 |
| 视频转音频 | 离线工具 | 用 Web Audio API 把本地视频（MP4、MKV、WebM、MOV）解成 WAV 或 MP3。 |
| 图片转换与缩放 | 离线工具 | 在 WebP、JPG、PNG 之间转换和缩放，可调质量和分辨率。 |
| PDF 压缩 | 离线工具 | 用内置 pdf-lib 在本地压缩 PDF 里的图片，文字仍可选择，提供三档压缩。 |
| 用户名检查 | 查询 | 同时检查 20 多个社交平台的用户名是否可用。 |
| 动画场景搜索 | 查询 | 用 trace.moe 反查动画截图，得到作品名、集数和时间点。 |
| TikTok 资料查询 | 查询 | 显示公开资料、统计、粉丝数和头像。 |
| 图片转 PDF | 离线工具 | 把多张 JPG、PNG 或 WebP 图片合成一个 PDF，提供 Fit 和 A4 预设。 |
| PDF 转图片 | 离线工具 | 把 PDF 页面渲染成高分辨率 JPG 或 PNG 图片。 |
| 视频帧率转换 | 离线工具 | 转换并重新采样视频帧率（15、24、30、60 FPS），支持硬件加速编码。 |

---

## 支持的平台与解析引擎

| 平台 | 域名 / 格式 | 能力 | 解析引擎 |
| :--- | :--- | :--- | :--- |
| <img src="https://cdn.simpleicons.org/instagram/E4405F" width="16" /> Instagram | `instagram.com`（`/p/`、`/reel/`、`/stories/`） | Reels / Stories / 图片 | 直接 Embed 提取、InDown（`indown.net`）与 SnapSave（`snapsave.app`） |
| <img src="https://cdn.simpleicons.org/tiktok/000000" width="16" /> TikTok | `tiktok.com`、`vt.tiktok.com` | 无水印视频 / 图集 / 实况照片 | TikDownloader（`tikdownloader.io`）与 TikTokIO（`tiktokio.com`），图集使用 TikWM（`tikwm.com`） |
| <img src="https://cdn.simpleicons.org/youtube/FF0000" width="16" /> YouTube | `youtube.com`、`youtu.be`、`music.youtube.com` | 播放列表 / 专辑 / MP4 / MP3 | Ytmp3.gg（`media.ytmp3.gg`）与 Ytmp3s.sc（`ytmp3s.sc`） |
| <img src="https://cdn.simpleicons.org/x/000000" width="16" /> Twitter (X) | `twitter.com`、`x.com` | 高清视频 / GIF | TwitterVideoDownloader（`twittervideodownloader.com`）与 SaveTWT（`savetwt.com`） |
| <img src="https://cdn.simpleicons.org/spotify/1DB954" width="16" /> Spotify | `open.spotify.com`（`track`、`album`、`playlist`、`/s/`） | 播放列表 / 专辑 / MP3 | SpotiDown（`spotidown.app`）与 SoundLoaders（`spotimate.app`） |
| <img src="https://cdn.simpleicons.org/applemusic/FA243C" width="16" /> Apple Music | `music.apple.com` | 专辑 / 播放列表 / MP3 | AplMate（`aplmate.com`） |
| <img src="https://cdn.simpleicons.org/soundcloud/FF5500" width="16" /> SoundCloud | `soundcloud.com`、`on.soundcloud.com` | 单曲 / MP3 / HLS 音频 | 直接调用 SoundCloud API（`api-v2.soundcloud.com`，动态 `client_id`） |
| <img src="https://cdn.simpleicons.org/pinterest/E60023" width="16" /> Pinterest | `pinterest.com`、`pin.it` | 视频 / 高清图片 | 直接解析 `pinimg.com` 与 PinDown（`pindown.io`） |
| <img src="https://cdn.simpleicons.org/facebook/1877F2" width="16" /> Facebook | `facebook.com`、`fb.watch` | Reels / 最高 1080p 视频 | SnapSave（`snapsave.app`） |
| <img src="https://cdn.simpleicons.org/xiaohongshu/FF2442" width="16" /> 小红书 | `xiaohongshu.com`、`xhslink.com`、`xhslink.cn`、`rednote.com` | 高清图片 / 视频 | 直接提取 `__INITIAL_STATE__` |
| <img src="https://cdn.simpleicons.org/sinaweibo/E6162D" width="16" /> 微博 | `weibo.com`、`weibo.cn`、`m.weibo.cn`、`/tv/show/` | 视频 / 多图 | 直接调用 `m.weibo.cn` API 与微博视频（`h5.video.weibo.com`） |
| <img src="https://cdn.simpleicons.org/threads/000000" width="16" /> Threads | `threads.com` | 视频 / 图片轮播 | Threadster（`threadster.app`） |
| <img src="https://cdn.simpleicons.org/bilibili/00A1D6" width="16" /> 哔哩哔哩 | `bilibili.com`、`b23.tv`、`bili.im`、`bilibili.tv` | 视频 / 音频（DASH 1080p） | Bilibili Web API 与 Wbi |
| <img src="https://cdn.simpleicons.org/pixiv/0096FA" width="16" /> Pixiv | `pixiv.net`（`artworks`） | 画廊 / Ugoira 转 MP4 | Pixiv AJAX API 与 Ugoira 压缩包转 MP4 |
| <img src="https://cdn.simpleicons.org/tiktok/000000" width="16" /> 抖音 | `douyin.com`、`v.douyin.com` | 无水印视频 / 图片 | `iesdouyin.com` API 与页面数据解析 |
| <img src="https://cdn.simpleicons.org/bandcamp/1DA1F2" width="16" /> Bandcamp | `*.bandcamp.com` | 单曲 / 专辑 / MP3 | 直接提取 `data-tralbum` 与 BandcampDownloader（`bandcampdownloader.app`） |
| <img src="https://cdn.simpleicons.org/reddit/FF4500" width="16" /> Reddit | `reddit.com`、`redd.it` | 带声音的高清视频 / 图片 | Reddit embed（`embed.reddit.com`），RapidSave 备用 |
| <img src="https://cdn.simpleicons.org/box/0061D5" width="16" /> TeraBox | `terabox.com`、`teraboxapp.com`、`1024tera.com`、`teraboxlink` | 直链 / 流（m3u8） | Sechno（`sechno.com`） |

---

## 开发者与源码构建

搭建开发环境、补充翻译或本地构建：

- 构建要求和 Android、iOS 编译说明见 [CONTRIBUTING.md](../CONTRIBUTING.md)。
- 版本记录见 [CHANGELOG.md](../CHANGELOG.md)。
- 英文目录树和技术栈见 [README.md](../README.md) 的 Tech Stack & Project Structure。

界面文案在 `public/js/i18n/locales/`。简体中文是 `zh.js`。缺键时自动回退到英文。

---

## 解析器架构

解析器用 esbuild 打成 IIFE，输出到 `public/js/scrapers/bundle.js`，包含全部 18 个平台引擎。

- 打包后的解析器随 GitHub Releases 的常规更新一起发布。
- 界面、桥接层和解析器封装以 GPL-3.0 开源。
- 平台解析修复可按 [CONTRIBUTING.md](../CONTRIBUTING.md) 提交。

---

## 免责声明

- 仅供个人和学习使用。Mori 用于个人媒体存档和研究。使用者须自行遵守当地版权法和各平台服务条款。
- 不托管媒体。Mori 不在外部服务器上托管、缓存或再分发媒体文件。下载都在用户设备上直接完成。
- 上游服务。Mori 会请求公开网页接口。如果你运营上游服务并希望移除某个接口，请开 GitHub Issue，或联系 riazrepo@gmail.com。

---

## 许可证

Mori 使用 [GNU 通用公共许可证 v3.0（GPL-3.0）](../LICENSE)。

- 修改或再分发本软件时，必须以 GPL-3.0 公开完整对应源代码。
- 未经遵守 GPL-3.0，不得商业再分发、换皮，或分发闭源构建。
- Mori 名称和项目标志归原作者所有。衍生项目必须使用不同的品牌。

---

## Star 增长历史

<p align="center">
  <a href="https://star-history.com/#coflyn/Mori&Date">
    <img src="https://api.star-history.com/svg?repos=coflyn/Mori&type=Date" alt="Star History Chart" width="100%" />
  </a>
</p>

---

由 coflyn 开发。  
WhatsApp 频道：https://whatsapp.com/channel/0029VbDXoqs6mYPSVp4UcT2A  
GitHub：https://github.com/coflyn  
Instagram：@\_coflyn
