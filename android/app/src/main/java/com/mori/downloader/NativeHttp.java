package com.mori.downloader;

import android.content.Context;
import android.net.Uri;
import android.util.Base64;
import android.util.Log;

import org.json.JSONObject;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

import okhttp3.Call;
import okhttp3.Cookie;
import okhttp3.CookieJar;
import okhttp3.Dns;
import okhttp3.Headers;
import okhttp3.HttpUrl;
import okhttp3.MediaType;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.RequestBody;
import okhttp3.Response;

/** Shared OkHttp client, cookie jar and JS request bridge for MainActivity and ShareActivity. */
final class NativeHttp {
    private static final String TAG = "MoriHttp";

    static final String DEFAULT_USER_AGENT =
            "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

    // In-memory only, keyed by host: cookies never go to another host and never outlive the process
    private static final CookieJar COOKIE_JAR = new CookieJar() {
        private final HashMap<String, List<Cookie>> store = new HashMap<>();

        @Override
        public synchronized void saveFromResponse(HttpUrl url, List<Cookie> cookies) {
            HashMap<String, Cookie> byName = new HashMap<>();
            List<Cookie> existing = store.get(url.host());
            if (existing != null) {
                for (Cookie c : existing) byName.put(c.name(), c);
            }
            for (Cookie c : cookies) byName.put(c.name(), c);
            store.put(url.host(), new ArrayList<>(byName.values()));
        }

        @Override
        public synchronized List<Cookie> loadForRequest(HttpUrl url) {
            List<Cookie> out = new ArrayList<>();
            List<Cookie> cookies = store.get(url.host());
            if (cookies == null) return out;
            long now = System.currentTimeMillis();
            for (Cookie c : cookies) {
                if (c.expiresAt() > now && c.matches(url)) out.add(c);
            }
            return out;
        }
    };

    private static volatile boolean forceIpv4;

    static final OkHttpClient CLIENT = new OkHttpClient.Builder()
            .connectTimeout(30, TimeUnit.SECONDS)
            .readTimeout(120, TimeUnit.SECONDS)
            .followRedirects(true)
            .followSslRedirects(true)
            .cookieJar(COOKIE_JAR)
            .dns(host -> pickAddresses(Dns.SYSTEM.lookup(host), forceIpv4))
            .build();

    private static final Map<String, Call> ACTIVE = new ConcurrentHashMap<>();

    private NativeHttp() {}

    static void loadSettings(Context ctx) {
        forceIpv4 = "true".equals(ctx.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE)
                .getString("mori_force_ipv4", "false"));
    }

    /** Keeps the IPv6 addresses when there is no IPv4 one, since dropping them would only break the request. */
    static List<InetAddress> pickAddresses(List<InetAddress> all, boolean ipv4Only) {
        if (!ipv4Only) return all;
        List<InetAddress> ipv4 = new ArrayList<>();
        for (InetAddress a : all) {
            if (a instanceof Inet4Address) ipv4.add(a);
        }
        return ipv4.isEmpty() ? all : ipv4;
    }

    static Headers buildHeaders(JSONObject in) {
        Headers.Builder hb = new Headers.Builder();
        if (in != null) {
            Iterator<String> keys = in.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                try {
                    hb.set(k, in.optString(k, ""));
                } catch (Exception ignored) {}
            }
        }
        if (hb.get("User-Agent") == null) hb.set("User-Agent", DEFAULT_USER_AGENT);
        return hb.build();
    }

    static String request(String optionsJson, String reqId) {
        Call call = null;
        try {
            JSONObject opts = new JSONObject(optionsJson);
            String url = opts.getString("url");
            String method = opts.optString("method", "GET").toUpperCase();
            JSONObject hdrsIn = opts.optJSONObject("headers");
            String body = opts.has("data") && !opts.isNull("data") ? opts.optString("data") : null;
            JSONObject params = opts.optJSONObject("params");
            String respType = opts.optString("responseType", "text");
            long timeoutMs = opts.optLong("timeout", 0);

            if (params != null && params.length() > 0) {
                StringBuilder sb = new StringBuilder(url.contains("?") ? url + "&" : url + "?");
                Iterator<String> keys = params.keys();
                while (keys.hasNext()) {
                    String k = keys.next();
                    sb.append(Uri.encode(k)).append("=").append(Uri.encode(params.getString(k)));
                    if (keys.hasNext()) sb.append("&");
                }
                url = sb.toString();
            }

            Headers headers = buildHeaders(hdrsIn);
            Request.Builder rb = new Request.Builder().url(url).headers(headers);
            if ("POST".equals(method) || "PUT".equals(method) || "PATCH".equals(method)) {
                String ct = headers.get("Content-Type");
                if (ct == null || ct.isEmpty()) {
                    String t = body != null ? body.trim() : "";
                    ct = (t.startsWith("{") || t.startsWith("["))
                            ? "application/json; charset=utf-8"
                            : "application/x-www-form-urlencoded; charset=utf-8";
                }
                RequestBody reqBody = RequestBody.create(body != null ? body : "", MediaType.parse(ct));
                if ("PUT".equals(method)) rb.put(reqBody);
                else if ("PATCH".equals(method)) rb.patch(reqBody);
                else rb.post(reqBody);
            } else if ("DELETE".equals(method)) {
                rb.delete();
            } else if ("HEAD".equals(method)) {
                rb.head();
            } else {
                rb.get();
            }

            call = CLIENT.newCall(rb.build());
            if (timeoutMs > 0) call.timeout().timeout(timeoutMs, TimeUnit.MILLISECONDS);
            if (reqId != null) ACTIVE.put(reqId, call);

            try (Response res = call.execute()) {
                JSONObject resHeaders = new JSONObject();
                for (String name : res.headers().names()) {
                    String lower = name.toLowerCase();
                    if ("set-cookie".equals(lower)) {
                        resHeaders.put("set-cookie", String.join("\n", res.headers().values(name)));
                    } else {
                        resHeaders.put(lower, res.header(name));
                    }
                }

                String resData;
                if (res.body() == null) {
                    resData = "";
                } else if ("arraybuffer".equals(respType) || "blob".equals(respType)) {
                    resData = Base64.encodeToString(res.body().bytes(), Base64.NO_WRAP);
                } else {
                    resData = res.body().string();
                }

                JSONObject result = new JSONObject();
                result.put("status", res.code());
                result.put("headers", resHeaders);
                result.put("data", resData);
                result.put("url", res.request().url().toString());
                return result.toString();
            }
        } catch (Throwable e) {
            String msg = call != null && call.isCanceled() ? "Cancelled"
                    : e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
            Log.e(TAG, "request error: " + msg);
            try {
                JSONObject err = new JSONObject();
                err.put("status", 0);
                err.put("data", "");
                err.put("error", msg);
                return err.toString();
            } catch (Exception ignored) {
                return "{\"status\":0,\"data\":\"\",\"error\":\"Request failed\"}";
            }
        } finally {
            if (reqId != null) ACTIVE.remove(reqId);
        }
    }

    static void cancel(String reqId) {
        if (reqId == null) return;
        Call call = ACTIVE.remove(reqId);
        if (call != null) call.cancel();
    }

    static String cookieHeader(String url) {
        try {
            HttpUrl hu = HttpUrl.parse(url);
            if (hu == null) return "";
            StringBuilder sb = new StringBuilder();
            for (Cookie c : COOKIE_JAR.loadForRequest(hu)) {
                if (sb.length() > 0) sb.append("; ");
                sb.append(c.name()).append("=").append(c.value());
            }
            return sb.toString();
        } catch (Exception e) {
            return "";
        }
    }

    static String callbackJs(String reqId, String result) {
        String id = JSONObject.quote(reqId != null ? reqId : "");
        String val = JSONObject.quote(result != null ? result : "");
        return "(function(){var id=" + id + ";" +
                "var cb=window.__moriNativeCallbacks&&window.__moriNativeCallbacks[id];" +
                "if(cb)delete window.__moriNativeCallbacks[id];" +
                "if(cb)cb(" + val + ");})();";
    }
}
