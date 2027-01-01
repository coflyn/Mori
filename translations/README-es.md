<p align="center">
  <img src="../assets/icon.png" width="128" alt="Logo de Mori">
</p>

<h1 align="center">Mori</h1>
<p align="center"><em>Guarda cualquier contenido, desde cualquier lugar.</em></p>
<p align="center"><a href="../README.md">English</a> · <a href="README-zh-CN.md">简体中文</a> · <a href="README-id.md">Bahasa Indonesia</a> · <strong>Español</strong></p>

<p align="center">
  <img src="https://shieldcn.dev/badge/Versi%C3%B3n-v4.10.1.svg" alt="Versión">
  <a href="https://www.npmjs.com/package/@coflyn/mori"><img src="https://shieldcn.dev/npm/@coflyn/mori.svg" alt="Versión de NPM"></a>
  <img src="https://shieldcn.dev/github/downloads/coflyn/Mori.svg" alt="Descargas">
  <img src="https://shieldcn.dev/github/stars/coflyn/Mori.svg" alt="Estrellas">
  <img src="https://shieldcn.dev/github/license/coflyn/Mori.svg" alt="Licencia">
  <img src="https://shieldcn.dev/badge/Plataforma-Android%20%7C%20iOS%20%7C%20CLI.svg" alt="Plataforma">
  <a href="https://whatsapp.com/channel/0029VbDXoqs6mYPSVp4UcT2A"><img src="https://shieldcn.dev/badge/WhatsApp-Canal.svg?icon=whatsapp" alt="Canal de WhatsApp"></a>
</p>

<div align="center">

Descarga vídeos, fotos y audio de 18 plataformas con herramientas multimedia integradas. Sin marcas de agua, cuentas ni rastreo. Todo se procesa localmente en tu dispositivo.

</div>

## Capturas de pantalla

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

## Tabla de contenidos

1. [Modo de uso](#modo-de-uso)
2. [Descarga e instalación](#descarga-e-instalación)
3. [Mori CLI (Terminal)](#mori-cli-terminal)
4. [Características](#características)
5. [Herramientas integradas](#herramientas-integradas)
6. [Plataformas compatibles y motores de extracción](#plataformas-compatibles-y-motores-de-extracción)
7. [Para desarrolladores y compilación](#para-desarrolladores-y-compilación)
8. [Arquitectura del motor de extracción](#arquitectura-del-motor-de-extracción)
9. [Aviso legal](#aviso-legal)
10. [Licencia](#licencia)

---

## Modo de uso

Descarga contenido multimedia en tres pasos:

1. Copia el enlace de un vídeo, foto o música desde cualquier aplicación compatible.
2. Abre Mori. La aplicación detecta el portapapeles automáticamente, o toca el botón Pegar (abajo a la derecha) y luego Analizar. En Android, también puedes presionar Compartir en cualquier publicación y elegir Mori.
3. Selecciona la calidad o formato y presiona Descargar. Los archivos se guardan directamente en tu galería o carpeta de música.

## Descarga e instalación

Los paquetes precompilados están disponibles en [GitHub Releases](https://github.com/coflyn/Mori/releases) y [npm](https://www.npmjs.com/package/@coflyn/mori).

| Plataforma | Paquete | Guía |
| :--- | :--- | :--- |
| <img src="https://cdn.simpleicons.org/android/3DDC84" width="16" /> Android | `Mori v...apk` | [Guía de instalación y Play Protect](GUIDE-es.md#instalación-en-android-y-solución-de-problemas) |
| <img src="https://cdn.simpleicons.org/apple/000000" width="16" /> iOS | `Mori v...ipa` | [Instalación con AltStore / TrollStore](GUIDE-es.md#guía-de-instalación-en-ios-sideloading) |
| <img src="https://cdn.simpleicons.org/npm/CB3837" width="16" /> CLI (Escritorio y Servidor) | `npx @coflyn/mori`<br>`npm install -g @coflyn/mori` | [Guía de Mori CLI](#mori-cli-terminal) |

> Para conocer los pasos detallados de instalación y resolución de errores, consulta la [Guía de usuario (GUIDE-es.md)](GUIDE-es.md).

> Nota: Las aplicaciones de escritorio tradicionales con interfaz gráfica fueron reemplazadas por Mori CLI (`@coflyn/mori`), lo que permite un uso directo desde la terminal y actualizaciones más sencillas sin bloqueos de seguridad del sistema operativo.

---

## Mori CLI (Terminal)

Mori también se ejecuta directamente en la terminal:

<p align="center">
  <img src="../assets/cli.webp" width="85%" alt="Vista previa de Mori CLI">
</p>

```bash
# Ejecutar directamente sin instalar
npx @coflyn/mori

# Descargar cualquier enlace directamente
npx @coflyn/mori <URL>

# Descargar solo audio (MP3)
npx @coflyn/mori <URL> -a

# Convertir álbum de fotos directamente a PDF
npx @coflyn/mori <URL> -p
```

O instalar de forma global:

```bash
npm install -g @coflyn/mori
mori
```

Características del CLI:
- Menú interactivo con navegación por flechas y comandos rápidos (`/history`, `/play <num>`, `/delete <num>`, `/config`, `/stats`, `/update`, `/clear`).
- Verificación automática de versión al iniciar que te avisa cuando hay una actualización disponible en npm.
- Descarga concurrente de carruseles de fotos y álbumes con barras de progreso en tiempo real.
- Actualizaciones directas desde la terminal con `mori --update` o `/update`.
- Consulta la [documentación del CLI (cli/README.md)](../cli/README.md) para ver la lista completa de comandos y argumentos.

## Características

- Descarga vídeos, fotos y audios sin marcas de agua de 18 plataformas (TikTok, Instagram, YouTube, Twitter/X, Spotify, Apple Music, SoundCloud, Pinterest, Facebook, Threads, Bandcamp, Pixiv, Bilibili, Douyin, RedNote, Weibo, Reddit, TeraBox).
- Reconocimiento de enlaces de discos en la nube chinos (Quark, UC, Baidu, Xunlei, 115, 123, Lanzou, Aliyun, etc.), conservando el enlace y código de extracción (Mori no descarga estos servidores directamente aún).
- Pantalla de inicio sencilla: pega un enlace, revisa el resultado, cambia el título ahí mismo y descarga. Galería, Herramientas y el gestor de descargas están a un toque desde el menú inferior izquierdo.
- Herramientas multimedia integradas: compresor de vídeo, conversor de FPS, extractor de audio sin conexión, conversor de imágenes, compresor de PDF, imágenes a PDF, PDF a imágenes, navegador con captura de transmisiones, verificador de nombres de usuario y buscador de escenas de anime.
- Actualizaciones directas de la APK desde la aplicación a través de GitHub Releases con registro de cambios traducido.
- Plantillas de nombres de archivo personalizables con `{platform}`, `{date}`, `{time}`, `{quality}`, `{num}` y `{title}`, con contadores secuenciales independientes por plataforma.
- Tamaño del archivo en cada botón de calidad antes de descargar, si el servidor lo indica.
- Progreso de descarga en tiempo real con contador de bytes, velocidad de transferencia, detección de cortes y estado de escritura en disco.
- Indexación automática en MediaStore para que los archivos aparezcan al instante en la galería y reproductores del sistema.
- Carpeta de descarga configurable, con soporte para tarjetas SD externas.
- Descarga de álbumes completos y listas de reproducción para Spotify, Apple Music y YouTube.
- Descargas paralelas de hasta 20 procesos simultáneos para álbumes y carruseles.
- Los archivos de más de 10 MB se descargan con 3 conexiones a la vez y continúan tras un corte de conexión, si el servidor lo permite.
- Burbuja flotante de descarga con anillo de progreso general, una lista cuyas filas se llenan según el progreso, y botones para pausar, reanudar y cancelar. Las descargas, lotes y listas en pausa pueden continuar después de cerrar la aplicación.
- Integración con el menú Compartir de Android (Quick Save) para renombrar y descargar sin necesidad de abrir la aplicación principal.
- Notificaciones de descarga en Android con progreso, velocidad y botón Cancelar.
- Descargador por lotes para procesar múltiples enlaces en cola, elegir qué resultados descargar y reintentar solo los enlaces fallidos.
- Reproductor multimedia integrado con barra de reproducción, avance con doble toque y control de audio.
- Galería multimedia interna para ver y filtrar vídeos, música, fotos y archivos PDF guardados.
- Conversión de carruseles de fotos a documentos PDF para lectura sin conexión.
- Bloqueo opcional por PIN o biometría con alcance configurable (Galería e Historial, solo Galería o solo Historial).
- Historial con favoritos, estadísticas de descarga, indicador de nuevos elementos, borrado múltiple y limpieza de entradas cuyos archivos ya no existen.
- Temas claro y oscuro con 8 paletas de color (default, mint, olive, rose, ocean, lavender, amber, slate).
- Barra de navegación clásica y estilo de vidrio líquido (beta), ambos opcionales.
- Página de diagnóstico con comprobación del estado de todos los extractores y un informe copiable.
- Descargas en segundo plano con soporte de bloqueo de suspensión (wake-lock).
- Disponible en 11 idiomas (inglés, indonesio, japonés, coreano, chino simplificado, árabe y kurdo con diseño RTL, ruso, tagalo, hindi y español).
- Funciona 100% en el dispositivo, sin cuentas, anuncios ni recopilación de datos.

---

## Herramientas integradas

La página Herramientas (menú inferior izquierdo) ofrece utilidades locales que se ejecutan directamente en tu dispositivo:

| Herramienta | Tipo | Descripción |
| :--- | :--- | :--- |
| Compresor de vídeo | Utilidad local | Reduce el tamaño del archivo de vídeo con aceleración por hardware, niveles predefinidos, tasa de bits personalizable y eliminación de audio. |
| Capturador de medios | Inspector de red | Navegador integrado que detecta transmisiones de vídeo, audio y HLS (.m3u8), bloqueando publicidad y rastreadores. |
| Extractor de vídeo a audio | Utilidad local | Convierte vídeos locales (MP4, MKV, WebM, MOV) a audio WAV o MP3 mediante la Web Audio API. |
| Conversor y escalador de imágenes | Utilidad local | Convierte y redimensiona imágenes entre WebP, JPG y PNG con control de calidad y resolución. |
| Compresor de documentos PDF | Utilidad local | Reduce las imágenes de un PDF en el dispositivo con pdf-lib y conserva el texto seleccionable, con tres niveles de compresión. |
| Verificador de nombres de usuario | Consulta | Comprueba la disponibilidad de un alias en más de 20 redes sociales de forma simultánea. |
| Buscador de escenas de anime | Consulta | Búsqueda inversa de capturas de anime a través de trace.moe para identificar título, número de episodio y minuto exacto. |
| Consulta de perfiles de TikTok | Consulta | Muestra información pública, estadísticas, cantidad de seguidores y foto de perfil. |
| Imágenes a PDF | Utilidad local | Combina varias imágenes JPG, PNG o WebP en un solo PDF con ajustes Fit y A4. |
| PDF a imágenes | Utilidad local | Convierte las páginas de un PDF en imágenes JPG o PNG de alta resolución. |
| Conversor de FPS de vídeo | Utilidad local | Convierte y remuestrea la tasa de fotogramas (15, 24, 30, 60 FPS) mediante MediaRecorder acelerado por hardware. |

---

## Plataformas compatibles y motores de extracción

| Plataforma | Dominios y formatos compatibles | Funciones | Motor de extracción / Proveedor |
| :--- | :--- | :--- | :--- |
| <img src="https://cdn.simpleicons.org/instagram/E4405F" width="16" /> Instagram | `instagram.com` (`/p/`, `/reel/`, `/stories/`) | Reels / Historias / Fotos | Extractor directo de Embed, InDown (`indown.net`) y SnapSave (`snapsave.app`) |
| <img src="https://cdn.simpleicons.org/tiktok/000000" width="16" /> TikTok | `tiktok.com`, `vt.tiktok.com` | Vídeo (sin marca de agua) / Fotos deslizables / Live Photos | TikDownloader (`tikdownloader.io`) y TikTokIO (`tiktokio.com`), TikWM (`tikwm.com`) para publicaciones de fotos |
| <img src="https://cdn.simpleicons.org/youtube/FF0000" width="16" /> YouTube | `youtube.com`, `youtu.be`, `music.youtube.com` | Listas / Álbumes / MP4 / MP3 | Ytmp3.gg (`media.ytmp3.gg`) y Ytmp3s.sc (`ytmp3s.sc`) |
| <img src="https://cdn.simpleicons.org/x/000000" width="16" /> Twitter (X) | `twitter.com`, `x.com` | Vídeo en alta definición / GIFs | TwitterVideoDownloader (`twittervideodownloader.com`) y SaveTWT (`savetwt.com`) |
| <img src="https://cdn.simpleicons.org/spotify/1DB954" width="16" /> Spotify | `open.spotify.com` (`track`, `album`, `playlist`, `/s/`) | Listas / Álbumes / MP3 | SpotiDown (`spotidown.app`) y SoundLoaders (`spotimate.app`) |
| <img src="https://cdn.simpleicons.org/applemusic/FA243C" width="16" /> Apple Music | `music.apple.com` | Álbum / Lista de reproducción / Pista MP3 | AplMate (`aplmate.com`) |
| <img src="https://cdn.simpleicons.org/soundcloud/FF5500" width="16" /> SoundCloud | `soundcloud.com`, `on.soundcloud.com` | Canción / MP3 / Audio HLS | API directa de SoundCloud (`api-v2.soundcloud.com`, `client_id` dinámico) |
| <img src="https://cdn.simpleicons.org/pinterest/E60023" width="16" /> Pinterest | `pinterest.com`, `pin.it` | Vídeos / Imágenes en alta definición | Extractor directo de `pinimg.com` y PinDown (`pindown.io`) |
| <img src="https://cdn.simpleicons.org/facebook/1877F2" width="16" /> Facebook | `facebook.com`, `fb.watch` | Reels / Vídeo hasta 1080p | SnapSave (`snapsave.app`) |
| <img src="https://cdn.simpleicons.org/xiaohongshu/FF2442" width="16" /> RedNote | `xiaohongshu.com`, `xhslink.com`, `xhslink.cn`, `rednote.com` | Fotos y vídeos en alta definición | Extractor directo de SSR `__INITIAL_STATE__` |
| <img src="https://cdn.simpleicons.org/sinaweibo/E6162D" width="16" /> Weibo | `weibo.com`, `weibo.cn`, `m.weibo.cn`, `/tv/show/` | Vídeo / Varias fotos | API directa de `m.weibo.cn` y Weibo TV (`h5.video.weibo.com`) |
| <img src="https://cdn.simpleicons.org/threads/000000" width="16" /> Threads | `threads.com` | Vídeo / Carrusel de fotos | Threadster (`threadster.app`) |
| <img src="https://cdn.simpleicons.org/bilibili/00A1D6" width="16" /> Bilibili | `bilibili.com`, `b23.tv`, `bili.im`, `bilibili.tv` | Vídeo / Audio (DASH 1080p) | API web directa de Bilibili (`api.bilibili.com` y `api.bilibili.tv`) y resolvedor Wbi |
| <img src="https://cdn.simpleicons.org/pixiv/0096FA" width="16" /> Pixiv | `pixiv.net` (`artworks`) | Galería / Conversión de Ugoira a MP4 | API AJAX directa de Pixiv y conversor Ugoira Zip a MP4 |
| <img src="https://cdn.simpleicons.org/tiktok/000000" width="16" /> Douyin | `douyin.com`, `v.douyin.com` | Vídeo (sin marca de agua) / Fotos | API directa de `iesdouyin.com` y resolvedor SSR multimarcador |
| <img src="https://cdn.simpleicons.org/bandcamp/1DA1F2" width="16" /> Bandcamp | `*.bandcamp.com` | Canción / Álbum / MP3 | Extractor directo de `data-tralbum` y BandcampDownloader (`bandcampdownloader.app`) |
| <img src="https://cdn.simpleicons.org/reddit/FF4500" width="16" /> Reddit | `reddit.com`, `redd.it` | Vídeo en alta definición con audio / Fotos | Reddit embed (`embed.reddit.com`), RapidSave como respaldo |
| <img src="https://cdn.simpleicons.org/box/0061D5" width="16" /> TeraBox | `terabox.com`, `teraboxapp.com`, `1024tera.com`, `teraboxlink` | Archivo directo / Transmisión (m3u8) | Sechno (`sechno.com`) |

---

## Para desarrolladores y compilación

Para configurar el entorno de desarrollo, contribuir con traducciones o compilar el proyecto:

- Consulta [CONTRIBUTING.md](../CONTRIBUTING.md) para conocer los requisitos y comandos de compilación en Android e iOS.
- Consulta [CHANGELOG.md](../CHANGELOG.md) para revisar el historial de versiones.

---

## Arquitectura del motor de extracción

Los extractores están empaquetados en `public/js/scrapers/bundle.js` mediante esbuild como un IIFE que incluye las 18 plataformas compatibles.

- El código compilado se distribuye con cada actualización de la aplicación a través de GitHub Releases.
- La interfaz, la capa de puente y los controladores de extracción son de código abierto bajo la licencia GPL-3.0.
- Si deseas corregir o actualizar un extractor, revisa las instrucciones en [CONTRIBUTING.md](../CONTRIBUTING.md).

---

## Aviso legal

- Uso personal y educativo: Mori está diseñado para el archivo personal de medios e investigación. Los usuarios son responsables de cumplir con las leyes de derechos de autor de su jurisdicción y los términos de servicio de cada plataforma.
- Sin alojamiento de archivos: Mori no aloja, almacena en caché ni redistribuye archivos multimedia en servidores propios. Todas las descargas se realizan directamente en el dispositivo del usuario.
- Servicios externos: Mori consulta puntos de acceso web públicos. Si administras un servicio externo y deseas solicitar la exclusión de un endpoint, abre un issue en GitHub o escribe a riazrepo@gmail.com.

---

## Licencia

Mori está protegido bajo la [Licencia Pública General de GNU v3.0 (GPL-3.0)](../LICENSE).

- Cualquier modificación o redistribución de este software debe publicarse con el código fuente completo bajo la misma licencia GPL-3.0.
- No se permite la redistribución comercial, el cambio de marca o la publicación de versiones cerradas de Mori sin cumplir con los términos de la GPL-3.0.
- El nombre y logotipo de Mori pertenecen al autor original. Los proyectos derivados deben utilizar una identidad gráfica diferente.

---

## Historial de Estrellas

<p align="center">
  <a href="https://star-history.com/#coflyn/Mori&Date">
    <img src="https://api.star-history.com/svg?repos=coflyn/Mori&type=Date" alt="Star History Chart" width="100%" />
  </a>
</p>

---

Desarrollado por coflyn.  
Canal de WhatsApp: https://whatsapp.com/channel/0029VbDXoqs6mYPSVp4UcT2A  
GitHub: https://github.com/coflyn  
Instagram: @\_coflyn
