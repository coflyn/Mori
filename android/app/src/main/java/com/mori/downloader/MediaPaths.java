package com.mori.downloader;

import android.Manifest;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Log;
import android.webkit.MimeTypeMap;

import java.io.File;

/** Resolves the file paths JS passes to the bridges, and indexes saved files in MediaStore. */
final class MediaPaths {
    private static final String TAG = "MoriPaths";

    private MediaPaths() {}

    static boolean hasAllFiles(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) return Environment.isExternalStorageManager();
        return context.checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    // Save folder for both activities: the chosen folder with All Files access, otherwise under Download/ (Foo -> Download/Mori/Foo)
    static File targetDir(String folder, boolean hasAllFiles) {
        File downloads = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        String clean = cleanFolder(folder);
        if (hasAllFiles && !clean.isEmpty()) {
            File dir = new File(Environment.getExternalStorageDirectory(), clean);
            if (dir.isDirectory() || dir.mkdirs()) return dir;
        }
        File dir = new File(downloads, downloadsSubfolder(clean));
        if (dir.isDirectory() || dir.mkdirs()) return dir;
        dir = new File(downloads, "Mori");
        dir.mkdirs();
        return dir;
    }

    static String cleanFolder(String folder) {
        return folder == null ? "" : folder.trim().replaceFirst("^/+", "").replaceFirst("^storage/emulated/0/+", "");
    }

    static String downloadsSubfolder(String clean) {
        if (clean.isEmpty() || clean.equalsIgnoreCase("download")) return "Mori";
        if (clean.toLowerCase().startsWith("download/")) {
            String sub = clean.substring(9).replaceFirst("^/+", "");
            return sub.isEmpty() ? "Mori" : sub;
        }
        return "Mori/" + clean;
    }

    static File resolve(String rawPath) {
        if (rawPath == null || rawPath.isEmpty() || rawPath.startsWith("content://")) return null;
        String clean = rawPath.startsWith("file://") ? rawPath.substring(7) : rawPath;
        clean = Uri.decode(clean);

        File direct = new File(clean);
        if (direct.isAbsolute() && direct.exists()) return direct;

        String rel = clean.replaceFirst("^/+", "").replaceFirst("^storage/emulated/0/+", "");
        String stripped = rel.replaceFirst("^(?i)(download|documents|pictures|movies|music|dcim)/+", "");
        File[] bases = new File[] {
                Environment.getExternalStorageDirectory(),
                Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES),
                Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES),
                Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
                Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MUSIC),
                Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DCIM),
        };
        for (File base : bases) {
            if (base == null) continue;
            File cand = new File(base, rel);
            if (cand.exists()) return cand;
            cand = new File(base, stripped);
            if (cand.exists()) return cand;
        }
        return null;
    }

    static String mimeType(String fileName) {
        String name = fileName != null ? fileName.toLowerCase() : "";
        int dot = name.lastIndexOf('.');
        if (dot >= 0 && dot < name.length() - 1) {
            String m = MimeTypeMap.getSingleton().getMimeTypeFromExtension(name.substring(dot + 1));
            if (m != null) return m;
        }
        if (name.matches(".*\\.(mp4|mov|webm|mkv)$")) return "video/mp4";
        if (name.matches(".*\\.(mp3|m4a|aac|wav|flac|opus|ogg)$")) return "audio/mpeg";
        if (name.matches(".*\\.(jpg|jpeg|png|webp|gif)$")) return "image/jpeg";
        if (name.endsWith(".pdf")) return "application/pdf";
        return null;
    }

    static void scan(Context context, File file) {
        Context app = context.getApplicationContext();
        String mime = mimeType(file.getName());
        MediaScannerConnection.scanFile(
                app,
                new String[] { file.getAbsolutePath() },
                mime != null ? new String[] { mime } : null,
                (path, uri) -> {
                    if (uri == null) return;
                    try {
                        ContentValues values = new ContentValues();
                        long nowMs = System.currentTimeMillis();
                        values.put(MediaStore.MediaColumns.DATE_MODIFIED, nowMs / 1000);
                        values.put(MediaStore.MediaColumns.DATE_ADDED, nowMs / 1000);
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                            values.put(MediaStore.MediaColumns.DATE_TAKEN, nowMs);
                        }
                        values.put(MediaStore.Video.VideoColumns.DATE_TAKEN, nowMs);
                        values.put(MediaStore.Images.ImageColumns.DATE_TAKEN, nowMs);
                        app.getContentResolver().update(uri, values, null, null);
                    } catch (Exception e) {
                        Log.e(TAG, "Failed to update MediaStore timestamp: " + e.getMessage());
                    }
                });
        try {
            Intent intent = new Intent(Intent.ACTION_MEDIA_SCANNER_SCAN_FILE);
            intent.setData(Uri.fromFile(file));
            app.sendBroadcast(intent);
        } catch (Exception ignored) {}
    }
}
