import { CapacitorHttp, getUserAgent } from "@mori/utils";

// Timeout in ms from settings (5-180 s), 30000 otherwise
export function getRequestTimeout() {
  const customSec = parseInt(localStorage.getItem("mori_request_timeout") as string, 10);
  if (!isNaN(customSec) && customSec >= 5 && customSec <= 180) {
    return customSec * 1000;
  }
  return 30000;
}

// Throws a readable error when an HTML block page (Cloudflare, rate limit) comes back instead of JSON
export function parseJsonResponse(data: any, serverName = "Server") {
  if (typeof data === "object" && data !== null) return data;
  if (typeof data === "string") {
    const trimmed = data.trim();
    if (trimmed.startsWith("<") || trimmed.startsWith("<!DOCTYPE")) {
      throw new Error(
        `${serverName} returned an HTML error page (blocked or rate-limited). Please try another server or check your network connection.`,
      );
    }
    try {
      return JSON.parse(trimmed);
    } catch (e) {
      throw new Error(`${serverName} returned an invalid response format.`);
    }
  }
  throw new Error(`${serverName} returned an empty response.`);
}

export interface ScraperRequest {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  data?: any;
  params?: Record<string, string>;
  responseType?: string;
  rawResponse?: boolean;
  parseJson?: boolean;
}

export type ScraperResult =
  | { status: true; result: any }
  | { status: false; message: string; statusCode?: number };

// Adds the active User-Agent and timeout, and parses JSON replies defensively
export async function scraperFetch(options: ScraperRequest, serverName = "Server"): Promise<any> {
  const method = (
    options.method || (options.data ? "POST" : "GET")
  ).toUpperCase();
  const headers = { ...options.headers };

  if (!headers["User-Agent"] && !headers["user-agent"]) {
    headers["User-Agent"] = getUserAgent();
  }

  const isHeaderSpoofing =
    localStorage.getItem("mori_header_spoofing") !== "false";
  const isBypassSsl = localStorage.getItem("mori_bypass_ssl") === "true";
  const isForceIpv4 = localStorage.getItem("mori_force_ipv4") === "true";

  if (isHeaderSpoofing) {
    try {
      const parsedUrl = new URL(options.url);
      if (!headers["Referer"] && !headers["referer"]) {
        headers["Referer"] = `${parsedUrl.protocol}//${parsedUrl.hostname}/`;
      }
    } catch (_) {}
    if (!headers["Accept"] && !headers["accept"]) {
      headers["Accept"] =
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8";
    }
    if (!headers["Accept-Language"] && !headers["accept-language"]) {
      headers["Accept-Language"] = "en-US,en;q=0.9,id;q=0.8";
    }
    if (!headers["Sec-Fetch-Dest"] && !headers["sec-fetch-dest"]) {
      headers["Sec-Fetch-Dest"] = "empty";
    }
    if (!headers["Sec-Fetch-Mode"] && !headers["sec-fetch-mode"]) {
      headers["Sec-Fetch-Mode"] = "cors";
    }
  }

  const httpConfig: Record<string, unknown> = {
    url: options.url,
    headers: headers,
    connectTimeout: getRequestTimeout(),
    readTimeout: getRequestTimeout(),
  };

  if (isBypassSsl) {
    httpConfig.disableSSLValidation = true;
  }
  if (isForceIpv4) {
    httpConfig.ipv4Only = true;
  }

  if (options.data !== undefined) httpConfig.data = options.data;
  if (options.params !== undefined) httpConfig.params = options.params;
  if (options.responseType !== undefined)
    httpConfig.responseType = options.responseType;

  let response;
  const nativeBridge = window.MoriMainBridge;
  const capHttp = window.Capacitor?.Plugins?.CapacitorHttp || CapacitorHttp;

  if (nativeBridge?.httpRequestAsync) {
    let fetchUrl = options.url;
    if (options.params) {
      const q = new URLSearchParams(options.params).toString();
      if (q) fetchUrl += (fetchUrl.includes("?") ? "&" : "?") + q;
    }
    const bridgeOpts: Record<string, unknown> = {
      url: fetchUrl,
      method,
      headers,
      responseType: options.responseType,
      timeout: getRequestTimeout(),
    };
    if (options.data !== undefined)
      bridgeOpts.data =
        typeof options.data === "object"
          ? JSON.stringify(options.data)
          : String(options.data);

    const reqId =
      "req_" + Math.random().toString(36).substring(2, 11) + "_" + Date.now();
    const raw = await new Promise<string>((resolve, reject) => {
      if (!window.__moriNativeCallbacks) window.__moriNativeCallbacks = {};
      const timeoutMs = getRequestTimeout();
      const timer = setTimeout(() => {
        nativeBridge.cancelHttpRequest?.(reqId);
        delete window.__moriNativeCallbacks![reqId];
        reject(
          new Error(
            `${serverName} request timed out after ${timeoutMs / 1000}s`,
          ),
        );
      }, timeoutMs + 2000);

      window.__moriNativeCallbacks[reqId] = (val) => {
        clearTimeout(timer);
        resolve(val);
      };
      nativeBridge.httpRequestAsync!(JSON.stringify(bridgeOpts), reqId);
    });
    const parsed = JSON.parse(raw);
    if (parsed.status === 0 && parsed.error) {
      throw new Error(`${serverName} request failed: ${parsed.error}`);
    }
    response = {
      status: parsed.status,
      headers: parsed.headers || {},
      data: parsed.data,
      url: parsed.url || options.url,
    };
  } else if (nativeBridge?.httpRequest) {
    let fetchUrl = options.url;
    if (options.params) {
      const q = new URLSearchParams(options.params).toString();
      if (q) fetchUrl += (fetchUrl.includes("?") ? "&" : "?") + q;
    }
    const bridgeOpts: Record<string, unknown> = {
      url: fetchUrl,
      method,
      headers,
      responseType: options.responseType,
      timeout: getRequestTimeout(),
    };
    if (options.data !== undefined)
      bridgeOpts.data =
        typeof options.data === "object"
          ? JSON.stringify(options.data)
          : String(options.data);
    const raw = nativeBridge.httpRequest(JSON.stringify(bridgeOpts));
    const parsed = JSON.parse(raw);
    if (parsed.status === 0 && parsed.error) {
      throw new Error(`${serverName} request failed: ${parsed.error}`);
    }
    response = {
      status: parsed.status,
      headers: parsed.headers || {},
      data: parsed.data,
      url: parsed.url || options.url,
    };
  } else if (capHttp) {
    if (method === "POST") {
      response = await capHttp.post(httpConfig);
    } else if (method === "PUT") {
      response = await capHttp.put(httpConfig);
    } else if (method === "DELETE") {
      response = await capHttp.delete(httpConfig);
    } else if (method === "HEAD") {
      response = await capHttp.request({ ...httpConfig, method });
    } else {
      response = await capHttp.get(httpConfig);
    }
    if (response && !response.url) response.url = options.url;
  } else {
    // Standard browser fetch fallback
    let fetchUrl = options.url;
    if (options.params) {
      const q = new URLSearchParams(options.params).toString();
      if (q) fetchUrl += (fetchUrl.includes("?") ? "&" : "?") + q;
    }

    let body = undefined;
    if (options.data !== undefined) {
      if (
        typeof options.data === "object" &&
        !(options.data instanceof FormData) &&
        !(options.data instanceof URLSearchParams)
      ) {
        if (
          headers["Content-Type"]?.includes("application/x-www-form-urlencoded")
        ) {
          body = new URLSearchParams(options.data).toString();
        } else {
          body = JSON.stringify(options.data);
          if (!headers["Content-Type"])
            headers["Content-Type"] = "application/json";
        }
      } else {
        body = options.data;
      }
    }

    const cleanHeaders = { ...headers };
    delete cleanHeaders["Host"];
    delete cleanHeaders["host"];
    // Node (CLI) sends these like the app's native client does; only a browser forbids them
    if (!(globalThis as any).process?.versions?.node) {
      delete cleanHeaders["Sec-Fetch-Mode"];
      delete cleanHeaders["sec-fetch-mode"];
      delete cleanHeaders["Sec-Fetch-Dest"];
      delete cleanHeaders["sec-fetch-dest"];
      delete cleanHeaders["User-Agent"];
      delete cleanHeaders["user-agent"];
      delete cleanHeaders["Referer"];
      delete cleanHeaders["referer"];
      delete cleanHeaders["Origin"];
      delete cleanHeaders["origin"];
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), getRequestTimeout());
    const res = await fetch(fetchUrl, {
      method,
      headers: cleanHeaders,
      body,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    const resData =
      options.responseType === "arraybuffer"
        ? await res.arrayBuffer()
        : await res.text();
    const resHeaders: Record<string, any> = Object.fromEntries(res.headers.entries());
    // entries() keeps only the last Set-Cookie; getCookiesFromHeaders takes an array
    const setCookies = res.headers.getSetCookie?.();
    if (setCookies?.length) resHeaders["set-cookie"] = setCookies;
    response = {
      status: res.status,
      headers: resHeaders,
      data: resData,
      url: res.url,
    };
  }

  if (options.rawResponse) {
    return response;
  }

  if (options.parseJson !== false) {
    return parseJsonResponse(response.data, serverName);
  }

  return response.data;
}

// Returns { status, result } on success, { status, message } on failure
export function createScraperResult(success: boolean, payload: any, statusCode: number | null = null): ScraperResult {
  if (success) {
    return { status: true, result: payload };
  }
  const res: ScraperResult = {
    status: false,
    message:
      typeof payload === "string"
        ? payload
        : payload?.message || "Scraping failed.",
  };
  if (statusCode !== null && statusCode !== undefined) {
    res.statusCode = statusCode;
  }
  return res;
}
