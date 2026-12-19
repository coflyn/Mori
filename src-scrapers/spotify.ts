import {
  CHROME_UA,
  getCookiesFromHeaders,
  serializeData,
  cleanUrl,
} from "@mori/utils";
import { scraperFetch, createScraperResult } from "./httpHelper.js";
import { createMultipartBody, tryParseJson } from "./text.js";

interface SoundloadersTrack {
  data: string;
  trackToken: string;
  base: string;
  title: string;
  artist: string;
  thumbnail: string;
}

export let _spSource: string | null = null;
let _slSessionCache: { cookies: string; time: number } | null = null;
let _spSessionCache: {
  cookies: string;
  baseData: Record<string, string>;
  time: number;
} | null = null;

// The CLI still selects servers through this; the app passes the source argument
export function setSpotifySource(source: string | null) {
  _spSource = source;
}

export async function scrapeSpotify(url: string, source?: string | null) {
  const src = source === undefined ? _spSource : source;
  _spSource = null;
  if (!src) {
    return { status: true, requireSource: true };
  }

  if (url.match(/spotify\.com\/s\//i)) {
    try {
      const resolveRes = await scraperFetch(
        {
          url: url,
          headers: { "User-Agent": "WhatsApp/2.21.19.21 A" },
          rawResponse: true,
        },
        "Spotify Link Resolver",
      );
      if (resolveRes) {
        if (resolveRes.url && !resolveRes.url.match(/spotify\.com\/s\//i)) {
          url = cleanUrl(resolveRes.url);
        } else if (resolveRes.data) {
          const htmlData =
            typeof resolveRes.data === "string"
              ? resolveRes.data
              : JSON.stringify(resolveRes.data);
          const ogMatch = htmlData.match(
            /<meta property="og:url" content="([^"]+)"/i,
          );
          if (ogMatch && ogMatch[1]) {
            url = cleanUrl(ogMatch[1]);
          } else {
            const schemeMatch = htmlData.match(
              /<script id="urlSchemeConfig" type="text\/plain">([^<]+)<\/script>/,
            );
            if (schemeMatch && schemeMatch[1]) {
              try {
                let b64 = schemeMatch[1];
                b64 = b64.padEnd(
                  b64.length + ((4 - (b64.length % 4)) % 4),
                  "=",
                );
                const decoded = JSON.parse(atob(b64));
                if (decoded && decoded.redirectUrl) {
                  url = cleanUrl(decoded.redirectUrl);
                }
              } catch (err) {}
            }
          }
        }
      }
    } catch (e) {
      console.warn("Failed to resolve Spotify short link", e);
    }
  }

  let currentStatus = null;
  try {
    if (src === "soundloaders") {
      const BASE = "https://spotimate.app";

      try {
        let cookies = "";
        const now = Date.now();
        if (_slSessionCache && now - _slSessionCache.time < 5 * 60 * 1000) {
          cookies = _slSessionCache.cookies;
        } else {
          const r1 = await scraperFetch(
            {
              url: BASE + "/en1",
              headers: {
                "User-Agent": CHROME_UA,
                Accept: "*/*",
              },
              rawResponse: true,
            },
            "SoundLoaders Home",
          );
          currentStatus = r1.status;
          cookies = getCookiesFromHeaders(r1.headers) || "";
          _slSessionCache = { cookies, time: now };
        }

        let token = "";
        try {
          const verifyRes = await scraperFetch(
            {
              url: BASE + "/api/userverify",
              method: "POST",
              data: "url=" + encodeURIComponent(url),
              headers: {
                "Content-Type":
                  "application/x-www-form-urlencoded; charset=UTF-8",
                "User-Agent": CHROME_UA,
                "X-Requested-With": "XMLHttpRequest",
                Referer: BASE + "/en1",
                Origin: BASE,
                ...(cookies ? { Cookie: cookies } : {}),
              },
              rawResponse: true,
            },
            "SoundLoaders Verify",
          );
          const vCookies = getCookiesFromHeaders(verifyRes.headers);
          if (vCookies) {
            cookies = cookies ? `${cookies}; ${vCookies}` : vCookies;
          }
          const vd = tryParseJson(verifyRes.data);
          if (vd?.success && vd?.token) token = vd.token;
        } catch {
          // proceed with empty token
        }

        const actMp = createMultipartBody({ url, cftoken: token });
        const actionRes = await scraperFetch(
          {
            url: BASE + "/action",
            method: "POST",
            data: actMp.body,
            headers: {
              "Content-Type": actMp.contentType,
              "User-Agent": CHROME_UA,
              Referer: BASE + "/en1",
              Origin: BASE,
              ...(cookies ? { Cookie: cookies } : {}),
            },
            rawResponse: true,
          },
          "SoundLoaders Action",
        );
        const aCookies = getCookiesFromHeaders(actionRes.headers);
        if (aCookies) {
          cookies = cookies ? `${cookies}; ${aCookies}` : aCookies;
        }
        _slSessionCache = { cookies, time: Date.now() };

        currentStatus = actionRes.status;
        const ad = tryParseJson(actionRes.data);
        if (!ad || ad.success === false) {
          throw new Error(ad?.message || "SoundLoaders returned failure.");
        }

        const actionHtml = ad.html || "";
        const parsed = parseSoundloadersTracks(actionHtml);

        if (parsed.tracks.length === 0) {
          throw new Error("No tracks found from SoundLoaders.");
        }

        const downloads = [];
        const isPlaylistOrAlbum = parsed.tracks.length > 1;

        for (let i = 0; i < parsed.tracks.length; i++) {
          const track = parsed.tracks[i];
          const prefix = isPlaylistOrAlbum
            ? `${(i + 1).toString().padStart(String(parsed.tracks.length).length, "0")}. `
            : "";
          const trackLabel = track.artist
            ? `${track.artist} - ${track.title}`
            : track.title;

          if (i === 0 && !isPlaylistOrAlbum) {
            // Single track: fetch direct download URL immediately
            try {
              const trackMp = createMultipartBody({
                data: track.data,
                base: track.base || url,
                token: track.trackToken,
              });
              const dlRes = await scraperFetch(
                {
                  url: BASE + "/action/track",
                  method: "POST",
                  data: trackMp.body,
                  headers: {
                    "Content-Type": trackMp.contentType,
                    "User-Agent": CHROME_UA,
                    Referer: BASE + "/en1",
                    Origin: BASE,
                    ...(cookies ? { Cookie: cookies } : {}),
                  },
                  rawResponse: true,
                },
                "SoundLoaders Download",
              );
              const dd = tryParseJson(dlRes.data);
              let dlHtml = dd?.data || dd?.html || "";
              const trackDls = dlHtml
                ? parseSoundloadersDownloads(dlHtml)
                : [];
              trackDls.forEach((td) => {
                downloads.push({
                  ...td,
                  type: isPlaylistOrAlbum
                    ? `${prefix}${trackLabel} [${td.type || "MP3"}]`
                    : td.type || "MP3",
                });
              });
            } catch (e) {}
          }

          // Lazy resolve fallback for playlist items
          if (downloads.length === 0 || isPlaylistOrAlbum) {
            downloads.push({
              type: isPlaylistOrAlbum
                ? `${prefix}${trackLabel} [MP3]`
                : "MP3",
              url: `soundloaders_resolve:${track.data}|||${track.trackToken}|||${encodeURIComponent(track.base || url)}|||${encodeURIComponent(cookies || "")}`,
            });
          }
        }

        if (downloads.length === 0) {
          throw new Error("No download links found from SoundLoaders.");
        }

        const typeSuffix =
          parsed.type === "playlist"
            ? " (Playlist)"
            : parsed.type === "album"
              ? " (Album)"
              : "";
        return createScraperResult(true, {
          title: parsed.artist
            ? `${parsed.artist} - ${parsed.title}${typeSuffix}`
            : `${parsed.title}${typeSuffix}`,
          thumbnail: parsed.thumbnail,
          downloads,
          sourceUrl: url,
        });
      } catch (soundloadersErr) {
        console.warn(
          "[SoundLoaders] Failed, falling back to SpotiDown...",
          soundloadersErr,
        );
        return await scrapeSpotify(url, "spotidown");
      }
    }

    // Default: SpotiDown
    let cookies = "";
    let baseData: Record<string, string> = {};
    const now = Date.now();
    const parser = new DOMParser();

    if (_spSessionCache && now - _spSessionCache.time < 5 * 60 * 1000) {
      cookies = _spSessionCache.cookies;
      baseData = { ..._spSessionCache.baseData };
    } else {
      const r1 = await scraperFetch(
        {
          url: "https://spotidown.app/",
          headers: { "User-Agent": CHROME_UA },
          rawResponse: true,
        },
        "SpotiDown Main",
      );
      currentStatus = r1.status;
      cookies = getCookiesFromHeaders(r1.headers);

      const doc1 = parser.parseFromString(r1.data, "text/html");
      const form = doc1.querySelector('form[name="spotifyurl"]');
      form?.querySelectorAll("input").forEach((input) => {
        const name = input.getAttribute("name");
        const value = input.getAttribute("value") || "";
        if (name && name !== "url") baseData[name] = value;
      });
      _spSessionCache = { cookies, baseData, time: now };
    }

    const data: Record<string, string> = { ...baseData, url: url };
    data["g-recaptcha-response"] = "dummy_token";

    const r2Headers: Record<string, string> = {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "User-Agent": CHROME_UA,
      Origin: "https://spotidown.app",
      Referer: "https://spotidown.app/",
      "X-Requested-With": "XMLHttpRequest",
    };
    if (cookies) r2Headers["Cookie"] = cookies;

    const r2 = await scraperFetch(
      {
        url: "https://spotidown.app/action",
        method: "POST",
        data: serializeData(data),
        headers: r2Headers,
        rawResponse: true,
      },
      "SpotiDown Action",
    );

    const r2Cookies = getCookiesFromHeaders(r2.headers);
    if (r2Cookies) {
      cookies = cookies ? `${cookies}; ${r2Cookies}` : r2Cookies;
      if (_spSessionCache) {
        _spSessionCache.cookies = cookies;
      }
    }

    const r2Data = tryParseJson(r2.data);

    if (r2Data.error) {
      _spSessionCache = null;
      throw new Error(r2Data.message || "Spotify error");
    }

    let finalHtml = r2Data.data || r2Data;
    const doc2 = parser.parseFromString(finalHtml, "text/html");
    const forms2 = doc2.querySelectorAll('form[name="submitspurl"]');

    const downloads = [];
    const isMultiTrack = forms2.length > 1;

    for (let i = 0; i < forms2.length; i++) {
      const form2 = forms2[i];
      const data2: Record<string, string> = {};
      form2.querySelectorAll("input").forEach((input) => {
        const name = input.getAttribute("name");
        const value = input.getAttribute("value") || "";
        if (name) data2[name] = value;
      });
      data2["g-recaptcha-response"] = "dummy_token";
      const prefix = isMultiTrack
        ? `${(i + 1).toString().padStart(String(forms2.length).length, "0")}. `
        : "";

      // Extract track title from base64 data input or form container
      let itemTitle = "";
      const dataVal = form2.querySelector<HTMLInputElement>('input[name="data"]')?.value;
      if (dataVal) {
        try {
          const dec = JSON.parse(atob(dataVal));
          const name = dec.name || dec.title || "";
          const artist = dec.artist || dec.singer || "";
          if (artist && name) itemTitle = `${artist} - ${name}`;
          else if (name) itemTitle = name;
        } catch (e) {}
      }
      if (!itemTitle) {
        const container =
          form2.closest(".col-md-4, .col-sm-6, .card, .row, div") ||
          form2.parentElement;
        if (container) {
          const h = container.querySelector("h3, h4, h5, .title, p");
          if (h && h.textContent.trim()) itemTitle = h.textContent.trim();
        }
      }

      if (i === 0 && !isMultiTrack) {
        // Fetch track 1 immediately for single track
        try {
          const trackMp = createMultipartBody({
            data: data2.data,
            base: data2.base || url,
            token: data2.token,
          });
          const r3HeadersMultipart: Record<string, string> = {
            "Content-Type": trackMp.contentType,
            "User-Agent": CHROME_UA,
            Origin: "https://spotidown.app",
            Referer: "https://spotidown.app/",
            "X-Requested-With": "XMLHttpRequest",
          };
          if (cookies) r3HeadersMultipart["Cookie"] = cookies;

          const r3 = await scraperFetch(
            {
              url: "https://spotidown.app/action/track",
              method: "POST",
              data: trackMp.body,
              headers: r3HeadersMultipart,
              rawResponse: true,
            },
            "SpotiDown Track",
          );
          const r3Data = tryParseJson(r3.data);
          const trackHtml = r3Data.data || r3Data;
          const doc3 = parser.parseFromString(trackHtml, "text/html");

          doc3.querySelectorAll("a").forEach((a) => {
            const link = a.getAttribute("href");
            const text = a.textContent.trim();
            if (
              link &&
              link.startsWith("http") &&
              !link.includes("premium.html") &&
              text !== "Download Another Song"
            ) {
              const trackTitle =
                doc3.querySelector("h3")?.textContent?.trim() || "";
              const artist = doc3.querySelector("p")?.textContent?.trim() || "";
              const fullLabel =
                artist && trackTitle
                  ? `${artist} - ${trackTitle}`
                  : trackTitle || text || "MP3";

              const isCover =
                text.toLowerCase().includes("cover") || link.includes("cover");
              const typeLabel = isCover ? "[Cover]" : "[MP3]";

              downloads.push({
                type: isMultiTrack
                  ? `${prefix}${fullLabel} ${typeLabel}`
                  : isCover
                    ? "Cover"
                    : "MP3",
                url: link,
              });
            }
          });
        } catch (e) {}
      }

      // Add lazy resolver link for playlist items or fallback
      if (downloads.length === 0 || isMultiTrack) {
        downloads.push({
          type: isMultiTrack
            ? `${prefix}${itemTitle || "Track " + (i + 1)} [MP3]`
            : "MP3",
          url: `spotidown_resolve:${data2.data || ""}|||${data2.token || ""}|||${encodeURIComponent(data2.base || url)}|||${encodeURIComponent(cookies || "")}`,
        });
      }
    }

    if (downloads.length === 0) {
      throw new Error("No download links found from SpotiDown.");
    }

    // Prioritize MP3 audio files over album cover images
    downloads.sort((a, b) => {
      const aIsCover =
        (a.type || "").includes("[Cover]") ||
        (a.type || "").toLowerCase() === "cover";
      const bIsCover =
        (b.type || "").includes("[Cover]") ||
        (b.type || "").toLowerCase() === "cover";
      if (aIsCover && !bIsCover) return 1;
      if (!aIsCover && bIsCover) return -1;
      return 0;
    });

    const title =
      doc2.querySelector("h3")?.textContent?.trim() || "Spotify Track";
    const artist = doc2.querySelector("p")?.textContent?.trim();
    const thumbnail = doc2.querySelector("img")?.getAttribute("src");

    return createScraperResult(true, {
      title: artist ? `${artist} - ${title}` : title,
      thumbnail,
      downloads,
      sourceUrl: url,
    });
  } catch (err: any) {
    return createScraperResult(false, err.message, currentStatus);
  }
}

function parseSoundloadersTracks(html: string) {
  const out: {
    title: string;
    artist: string;
    thumbnail: string;
    type: string;
    tracks: SoundloadersTrack[];
  } = {
    title: "",
    artist: "",
    thumbnail: "",
    type: "track",
    tracks: [],
  };

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  const img = doc.querySelector(".spotimate img, .spotifymate img, .dltracks img");
  if (img) out.thumbnail = img.getAttribute("src") || "";

  const titleEl = doc.querySelector("[itemprop='name'], h2, h3");
  if (titleEl) out.title = titleEl.textContent.trim();

  const artistEl = doc.querySelector(".spotimate-middle p, .spotifymate-middle p, .grid-text");
  if (artistEl) out.artist = artistEl.textContent.trim();

  if (html.includes("playlist-songs") || html.includes("Playlist") || html.includes("dltracks")) {
    out.type = html.includes("Album") ? "album" : "playlist";
  }

  doc.querySelectorAll("form").forEach((form) => {
    const dataInput = form.querySelector("input[name='data']");
    const tokenInput = form.querySelector("input[name='token'], input[name='track_token']");
    const baseInput = form.querySelector("input[name='base']");

    if (!dataInput && !tokenInput) return;

    const track = {
      data: dataInput?.getAttribute("value") || "",
      trackToken: tokenInput?.getAttribute("value") || "",
      base: baseInput?.getAttribute("value") || "",
      title: "",
      artist: "",
      thumbnail: "",
    };

    if (track.data) {
      try {
        const decoded = JSON.parse(atob(track.data));
        track.title = decoded.name || decoded.title || "";
        track.artist = decoded.artist || decoded.singer || "";
        track.thumbnail = decoded.cover || "";
      } catch {}
    }

    if (!out.thumbnail && track.thumbnail) out.thumbnail = track.thumbnail;
    if (!out.title && track.title) out.title = track.title;
    if (!out.artist && track.artist) out.artist = track.artist;

    out.tracks.push(track);
  });

  return out;
}

function parseSoundloadersDownloads(html: string) {
  const downloads: { type: string; url: string }[] = [];
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, "text/html");

  doc.querySelectorAll("a").forEach((a) => {
    const link = a.getAttribute("href")?.trim();
    const text = a.textContent.trim();

    if (
      link &&
      link.startsWith("http") &&
      text !== "Download Another Song" &&
      !link.includes("tunecable.com") &&
      !link.includes("premium")
    ) {
      const isCover =
        text.toLowerCase().includes("cover") ||
        link.includes("cover") ||
        link.includes("scdn.co") ||
        link.match(/\.(jpg|jpeg|png|webp)(\?.*)?$/i);
      const typeLabel = isCover ? "Cover [HD]" : "MP3";

      downloads.push({
        type: typeLabel,
        url: link,
      });
    }
  });

  return downloads;
}
