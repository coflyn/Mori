package com.mori.downloader;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;


import okhttp3.Call;
import okhttp3.Request;
import okhttp3.Response;

public class ShareActivity extends AppCompatActivity {

    private static final String TAG = "MoriShare";

    private WebView webView;
    private String sharedUrl = "";
    private ExecutorService executor = Executors.newCachedThreadPool();
    private Handler mainHandler = new Handler(Looper.getMainLooper());

    private static final Set<Call> activeDownloads = ConcurrentHashMap.newKeySet();

    static void cancelActiveDownloads() {
        for (Call call : activeDownloads) call.cancel();
    }

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Extract shared URL from intent
        Intent intent = getIntent();
        if (Intent.ACTION_SEND.equals(intent.getAction()) && "text/plain".equals(intent.getType())) {
            String text = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (text != null) {
                // Extract first URL from text
                java.util.regex.Matcher m = java.util.regex.Pattern
                        .compile("https?://[\\x21-\\x7E]+")
                        .matcher(text);
                sharedUrl = m.find() ? m.group() : text.trim();
            }
        }

        if (sharedUrl.isEmpty()) {
            finish();
            return;
        }

        if (getWindow() != null) {
            getWindow().setBackgroundDrawableResource(android.R.color.transparent);
        }

        setupWebView();
        setContentView(webView);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
        }
        // Do NOT call executor.shutdownNow() here so background download tasks keep running!
        super.onDestroy();
    }

    private void setupWebView() {
        webView = new WebView(this);
        webView.setBackgroundColor(Color.TRANSPARENT);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(true);
        // No cross-origin access from file:// pages; network goes through MoriShareBridge.
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);

        // Expose JavascriptInterface
        MoriShareBridge shareBridge = new MoriShareBridge();
        webView.addJavascriptInterface(shareBridge, "MoriShareBridge");
        webView.addJavascriptInterface(shareBridge, "MoriMainBridge");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                injectConfig();
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // The JS bridges are exposed to whatever page this WebView shows,
                // so never let it navigate away from the bundled share page.
                String target = request.getUrl().toString();
                return !target.startsWith("file:///android_asset/public/");
            }
        });

        webView.loadUrl("file:///android_asset/public/share.html");
    }

    private void injectConfig() {
        SharedPreferences prefs = getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
        String defaultLang = "en";
        try {
            String sysLang = java.util.Locale.getDefault().getLanguage();
            if (sysLang != null) {
                String l = sysLang.toLowerCase();
                if (l.startsWith("zh")) defaultLang = "zh";
                else if (l.startsWith("id") || l.startsWith("in")) defaultLang = "id";
                else if (l.startsWith("ja")) defaultLang = "ja";
                else if (l.startsWith("ko")) defaultLang = "ko";
                else if (l.startsWith("ar")) defaultLang = "ar";
                else if (l.startsWith("ru")) defaultLang = "ru";
                else if (l.startsWith("tl") || l.startsWith("fil")) defaultLang = "tl";
                else if (l.startsWith("hi")) defaultLang = "hi";
                else if (l.startsWith("es")) defaultLang = "es";
            }
        } catch (Exception ignored) {}
        String lang = prefs.getString("mori_lang", defaultLang);
        String theme = prefs.getString("mori_theme", "dark");
        String font = prefs.getString("mori_font", "display");
        String preferServer = prefs.getString("mori_prefer_server", "ask");
        String downloadPath = prefs.getString("mori_download_path", "Mori");
        String musicPath = prefs.getString("mori_music_path", "");
        String autoFolder = prefs.getString("mori_auto_folder", "true");
        String filenameTemplate = prefs.getString("mori_filename", "title");
        String filenameCustom = prefs.getString("mori_filename_custom", "");
        String incognito = prefs.getString("mori_incognito", "false");

        // JSON-quote every value so quotes or backslashes in a setting cannot break the script
        String js = "window.__MORI_SHARE_URL = " + JSONObject.quote(sharedUrl) + ";" +
                "try { " +
                "  localStorage.setItem('mori_lang', " + JSONObject.quote(lang) + ");" +
                "  localStorage.setItem('mori_theme', " + JSONObject.quote(theme) + ");" +
                "  localStorage.setItem('mori_font', " + JSONObject.quote(font) + ");" +
                "  localStorage.setItem('mori_prefer_server', " + JSONObject.quote(preferServer) + ");" +
                "  localStorage.setItem('mori_download_path', " + JSONObject.quote(downloadPath) + ");" +
                "  localStorage.setItem('mori_music_path', " + JSONObject.quote(musicPath) + ");" +
                "  localStorage.setItem('mori_auto_folder', " + JSONObject.quote(autoFolder) + ");" +
                "  localStorage.setItem('mori_filename', " + JSONObject.quote(filenameTemplate) + ");" +
                "  localStorage.setItem('mori_filename_custom', " + JSONObject.quote(filenameCustom) + ");" +
                "  localStorage.setItem('mori_incognito', " + JSONObject.quote(incognito) + ");" +
                "} catch(e) {};" +
                "if (typeof window.onMoriConfigReady === 'function') window.onMoriConfigReady();";
        webView.evaluateJavascript(js, null);
    }

    static final Object PENDING_HISTORY_LOCK = new Object();

    private static org.json.JSONArray readPendingList(SharedPreferences prefs) {
        try {
            return new org.json.JSONArray(prefs.getString("mori_pending_share_history_list", "[]"));
        } catch (Exception e) {
            return new org.json.JSONArray();
        }
    }

    /** Attach a saved file to the pending history entry for the shared URL (newest first) */
    private void appendPendingHistoryFile(String path, String fileTitle, String entryTitle) {
        synchronized (PENDING_HISTORY_LOCK) {
            try {
                SharedPreferences prefs = getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
                if ("true".equals(prefs.getString("mori_incognito", "false"))) return;
                org.json.JSONArray list = readPendingList(prefs);

                JSONObject fObj = new JSONObject();
                fObj.put("path", path);
                fObj.put("uri", path);
                fObj.put("type", path.toLowerCase().endsWith(".mp4") ? "VIDEO" : "IMAGE");
                fObj.put("title", fileTitle);

                JSONObject item = null;
                int idx = -1;
                for (int i = list.length() - 1; i >= 0; i--) {
                    Object raw = list.opt(i);
                    JSONObject cand = null;
                    if (raw instanceof JSONObject) cand = (JSONObject) raw;
                    else if (raw instanceof String) {
                        try { cand = new JSONObject((String) raw); } catch (Exception ignored) {}
                    }
                    if (cand != null && sharedUrl.equals(cand.optString("url"))) {
                        item = cand;
                        idx = i;
                        break;
                    }
                }

                if (item == null) {
                    item = new JSONObject();
                    item.put("title", entryTitle != null ? entryTitle : "Media");
                    item.put("url", sharedUrl);
                    item.put("sourceUrl", sharedUrl);
                    item.put("timestamp", System.currentTimeMillis());
                }
                org.json.JSONArray localFiles = item.optJSONArray("localFiles");
                if (localFiles == null) localFiles = new org.json.JSONArray();
                localFiles.put(fObj);
                item.put("localFiles", localFiles);
                item.put("localUri", path);
                if (idx >= 0) list.put(idx, item);
                else list.put(item);

                prefs.edit().putString("mori_pending_share_history_list", list.toString()).commit();
            } catch (Exception e) {
                Log.e(TAG, "Native update pending history error: " + e.getMessage());
            }
        }
    }

    private void showDownloadCompleteNotification(String title) {
        MoriNotifications.showComplete(this, title, null);
    }

    private void showDownloadFailedNotification(String title, String reason) {
        MoriNotifications.showFailed(this, title + ": " + reason, null);
    }

    public class MoriShareBridge {
        @JavascriptInterface
        public boolean hasAllFilesPermission() {
            return Build.VERSION.SDK_INT < Build.VERSION_CODES.R || Environment.isExternalStorageManager();
        }

        @JavascriptInterface
        public void httpRequestAsync(String optionsJson, String reqId) {
            executor.execute(() -> {
                String result = NativeHttp.request(optionsJson, reqId);
                mainHandler.post(() -> {
                    if (webView != null) webView.evaluateJavascript(NativeHttp.callbackJs(reqId, result), null);
                });
            });
        }

        @JavascriptInterface
        public String httpRequest(String optionsJson) {
            return NativeHttp.request(optionsJson, null);
        }

        @JavascriptInterface
        public void cancelHttpRequest(String reqId) {
            NativeHttp.cancel(reqId);
        }

        @JavascriptInterface
        public String getCookiesForUrl(String urlStr) {
            return NativeHttp.cookieHeader(urlStr);
        }

        /**
         * Download a file natively via OkHttp.
         * Called from share.js after scraping succeeds.
         *
         * @param url         Direct media URL
         * @param filename    Target filename (will be sanitized)
         * @param folder      Subfolder under Downloads/ (e.g. "Mori/TikTok")
         * @param headersJson Extra headers JSON or empty string
         * @param title       Title shown in completion notification
         */
        @JavascriptInterface
        public void downloadFile(String url, String filename, String folder, String headersJson, String title) {
            executor.execute(() -> {
                // Start Foreground Service for background protection
                try {
                    Intent sIntent = new Intent(ShareActivity.this, DownloadForegroundService.class);
                    sIntent.putExtra("title", title != null ? title : getString(R.string.notif_downloading));
                    sIntent.putExtra(DownloadForegroundService.EXTRA_OWNER, DownloadForegroundService.OWNER_SHARE);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        startForegroundService(sIntent);
                    } else {
                        startService(sIntent);
                    }
                } catch (Exception e) {
                    Log.w(TAG, "Failed to start DownloadForegroundService in ShareActivity: " + e.getMessage());
                }

                File tempFile = null;
                Call call = null;
                try {
                    JSONObject hdrs = null;
                    if (headersJson != null && !headersJson.isEmpty()) {
                        try { hdrs = new JSONObject(headersJson); } catch (Exception ignored) {}
                    }
                    Request req = new Request.Builder().url(url).headers(NativeHttp.buildHeaders(hdrs)).build();
                    call = NativeHttp.CLIENT.newCall(req);
                    activeDownloads.add(call);
                    Response res = call.execute();

                    if (!res.isSuccessful() || res.body() == null) {
                        final String errMsg = "HTTP " + res.code();
                        res.close();
                        mainHandler.post(() -> {
                            showDownloadFailedNotification(title, errMsg);
                            webView.evaluateJavascript(
                                "window.onDownloadFailed && window.onDownloadFailed('" +
                                esc(filename) + "', '" + esc(errMsg) + "')", null);
                        });
                        return;
                    }

                    // Resolve custom target directory across storage (e.g. Movies/Mori, Music/Mori, Download/Mori, or custom)
                    boolean hasAllFiles = true;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        hasAllFiles = Environment.isExternalStorageManager();
                    }

                    File targetDir;
                    if (hasAllFiles && folder != null && !folder.trim().isEmpty()) {
                        String trimmed = folder.trim();
                        if (trimmed.startsWith("/")) {
                            targetDir = new File(trimmed);
                        } else {
                            targetDir = new File(Environment.getExternalStorageDirectory(), trimmed);
                        }
                    } else {
                        String sub = "Mori";
                        if (folder != null && folder.trim().toLowerCase().startsWith("download/")) {
                            sub = folder.trim().substring(9).trim();
                        }
                        targetDir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), sub.isEmpty() ? "Mori" : sub);
                    }
                    if (!targetDir.exists()) {
                        if (!targetDir.mkdirs()) {
                            targetDir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Mori");
                            targetDir.mkdirs();
                        }
                    }

                    String sanitizedName = sanitize(filename);
                    int dotPos = sanitizedName.lastIndexOf('.');
                    if (dotPos > 0 && dotPos < sanitizedName.length() - 1) {
                        sanitizedName = sanitizedName.substring(0, dotPos) + "." + sanitizedName.substring(dotPos + 1).toLowerCase();
                    }
                    File targetFile = new File(targetDir, sanitizedName);
                    if (targetFile.exists()) {
                        int dot = sanitizedName.lastIndexOf('.');
                        String stem = dot > 0 ? sanitizedName.substring(0, dot) : sanitizedName;
                        String ext  = dot > 0 ? sanitizedName.substring(dot).toLowerCase() : "";
                        int c = 1;
                        while (targetFile.exists()) {
                            targetFile = new File(targetDir, stem + "_" + c + ext);
                            c++;
                        }
                    }

                    // Write to .tmp file first
                    tempFile = new File(targetDir, targetFile.getName() + ".tmp");

                    try (InputStream is = res.body().byteStream();
                         FileOutputStream fos = new FileOutputStream(tempFile)) {
                        byte[] buf = new byte[8192];
                        int n;
                        while ((n = is.read(buf)) != -1) fos.write(buf, 0, n);
                    }

                    // Atomic rename from .tmp to final target file
                    if (!tempFile.renameTo(targetFile)) {
                        // Fallback copy if renameTo fails
                        try (InputStream in = new java.io.FileInputStream(tempFile);
                             FileOutputStream out = new FileOutputStream(targetFile)) {
                            byte[] buf = new byte[8192];
                            int n;
                            while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
                        }
                        tempFile.delete();
                    }

                    // Explicitly set modified timestamp to NOW (today's date)
                    targetFile.setLastModified(System.currentTimeMillis());

                    final File saved = targetFile;
                    MediaPaths.scan(ShareActivity.this, saved);

                    appendPendingHistoryFile(saved.getAbsolutePath(), title != null ? title : filename, title);

                    mainHandler.post(() -> {
                        showDownloadCompleteNotification(title);
                        if (webView != null) {
                            webView.evaluateJavascript(
                                "window.onDownloadComplete && window.onDownloadComplete('" +
                                esc(filename) + "', '" + esc(saved.getAbsolutePath()) + "')", null);
                        }
                    });

                } catch (Exception e) {
                    Log.e(TAG, "downloadFile error: " + e.getMessage());
                    mainHandler.post(() -> {
                        showDownloadFailedNotification(title, e.getMessage());
                        webView.evaluateJavascript(
                            "window.onDownloadFailed && window.onDownloadFailed('" +
                            esc(filename) + "', '" + esc(e.getMessage()) + "')", null);
                    });
                } finally {
                    if (call != null) activeDownloads.remove(call);
                    if (tempFile != null && tempFile.exists()) tempFile.delete();
                    DownloadForegroundService.release(ShareActivity.this, DownloadForegroundService.OWNER_SHARE);
                }
            });
        }

        /** Save pending share history entry to SharedPreferences for main app to merge */
        @JavascriptInterface
        public void savePendingHistory(String itemJson) {
            if (itemJson == null || itemJson.trim().isEmpty()) return;
            synchronized (PENDING_HISTORY_LOCK) {
                try {
                    SharedPreferences prefs = getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
                    org.json.JSONArray list = readPendingList(prefs);
                    try {
                        list.put(new JSONObject(itemJson));
                    } catch (Exception e) {
                        list.put(itemJson);
                    }
                    prefs.edit().putString("mori_pending_share_history_list", list.toString()).commit();
                } catch (Exception e) {
                    Log.e(TAG, "savePendingHistory error: " + e.getMessage());
                }
            }
        }

        @JavascriptInterface
        public String getPendingHistoryList() {
            try {
                SharedPreferences prefs = getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
                return prefs.getString("mori_pending_share_history_list", "[]");
            } catch (Exception e) {
                return "[]";
            }
        }

        @JavascriptInterface
        public void clearPendingHistoryList() {
            synchronized (PENDING_HISTORY_LOCK) {
                try {
                    SharedPreferences prefs = getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE);
                    prefs.edit().remove("mori_pending_share_history_list").commit();
                } catch (Exception ignored) {}
            }
        }

        /** Dismiss the share overlay */
        @JavascriptInterface
        public void dismiss() {
            mainHandler.post(() -> {
                try {
                    android.webkit.CookieManager.getInstance().flush();
                } catch (Exception ignored) {}
                finish();
            });
        }

        /** Show a native Toast message */
        @JavascriptInterface
        public void showToast(String message) {
            mainHandler.post(() ->
                android.widget.Toast.makeText(ShareActivity.this, message, android.widget.Toast.LENGTH_SHORT).show()
            );
        }

        private String esc(String s) {
            if (s == null) return "";
            return s.replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ").replace("\r", "");
        }
    }
    
    private String sanitize(String name) {
        if (name == null) return "Mori_Media";
        String clean = name.replaceAll("[\\\\/:*?\"<>|]", "_").trim();
        // Remove leading dots to prevent creating Android hidden files (.filename)
        while (clean.startsWith(".")) {
            clean = clean.substring(1).trim();
        }
        return clean.isEmpty() ? "Mori_Media" : clean;
    }
}
