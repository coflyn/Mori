// spotidown.js — requests to spotidown.app, shared by the Spotify scraper and the resolver
import { CHROME_UA, getCookiesFromHeaders } from "@mori/utils";
import { scraperFetch } from "./httpHelper.js";
import { createMultipartBody, tryParseJson } from "./text.js";

const SPOTIDOWN = "https://spotidown.app";

// Every POST needs a one-time token from <path>/token and the cookies of the session that listed the track
export async function spotidownPost(path: string, fields: Record<string, string>, cookies = "") {
  const send = async (target: string, body: Record<string, string>) => {
    const mp = createMultipartBody({ ...body, lang: "en" });
    const res = await scraperFetch(
      {
        url: SPOTIDOWN + target,
        method: "POST",
        data: mp.body,
        headers: {
          "Content-Type": mp.contentType,
          "User-Agent": CHROME_UA,
          "X-Requested-With": "XMLHttpRequest",
          Origin: SPOTIDOWN,
          Referer: SPOTIDOWN + "/",
          ...(cookies ? { Cookie: cookies } : {}),
        },
        rawResponse: true,
      },
      "SpotiDown",
    );
    cookies = getCookiesFromHeaders(res.headers) || cookies;
    const json = tryParseJson(res.data);
    if (json?.turnstile) {
      throw Object.assign(
        new Error("SpotiDown is asking for a browser check. Try the other server, or try again later."),
        { status: res.status, blocked: true },
      );
    }
    if (!json || typeof json !== "object" || json.error) {
      throw Object.assign(new Error(json?.message || "SpotiDown returned an invalid response."), {
        status: res.status,
      });
    }
    return json;
  };

  const { token } = await send(`${path}/token`, fields);
  const json = await send(path, { ...fields, request_token: token });
  return { html: String(json.data || ""), cookies };
}

export function formFields(form: Element) {
  const fields: Record<string, string> = {};
  form.querySelectorAll("input").forEach((input) => {
    const name = input.getAttribute("name");
    if (name) fields[name] = input.getAttribute("value") || "";
  });
  return fields;
}
