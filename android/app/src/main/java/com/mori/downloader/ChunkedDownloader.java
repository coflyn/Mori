package com.mori.downloader;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.util.ArrayDeque;
import java.util.Collections;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import okhttp3.Call;
import okhttp3.CookieJar;
import okhttp3.Headers;
import okhttp3.OkHttpClient;
import okhttp3.Protocol;
import okhttp3.Request;
import okhttp3.Response;

/** Downloads one file as parallel byte ranges and retries only the missing bytes. No android.* imports, so unit tests can run it. */
final class ChunkedDownloader {
    interface Progress {
        /** total is -1 when the server does not say. */
        void update(long done, long total);
    }

    private static final int CONNECTIONS = 3;
    /** Across all downloads. Every file keeps one connection, so more files than this still go over it. */
    static final int MAX_TOTAL_CONNECTIONS = 8;
    static final AtomicInteger OPEN_CONNECTIONS = new AtomicInteger();
    private static final int MAX_TRIES = 3;
    private static final int DEFAULT_CHUNK = 10 * 1024 * 1024;
    private static final long DEFAULT_RETRY_WINDOW_MS = 120_000;
    private static final Pattern CONTENT_RANGE = Pattern.compile("bytes (\\d+)-\\d+/(\\d+)");

    /** An error another try cannot fix. */
    private static final class FatalException extends IOException {
        FatalException(String message) { super(message); }
    }

    private static final class HttpException extends IOException {
        final int code;
        HttpException(int code) {
            super("HTTP " + code);
            this.code = code;
        }
    }

    private final OkHttpClient client;
    private final Headers headers;
    private final Progress progress;
    private final int chunkSize;
    private final long retryWindowMs;
    private final Object lock = new Object();
    private final Map<Thread, Call> calls = new ConcurrentHashMap<>();
    private final ArrayDeque<long[]> queue = new ArrayDeque<>(); // {next byte, end (exclusive)}
    private String url;
    private FileChannel file;
    private int workers;
    private boolean parallelRefused;
    private long total = -1;
    private long done;
    private long lastProgress;
    private long lastReport;
    private IOException failure;
    private volatile boolean stopped;
    private volatile boolean cancelled;

    ChunkedDownloader(OkHttpClient base, String url, Headers headers, boolean retry, Progress progress) {
        this(base, url, headers, progress, DEFAULT_CHUNK, retry ? DEFAULT_RETRY_WINDOW_MS : 0);
    }

    ChunkedDownloader(OkHttpClient base, String url, Headers headers, Progress progress, int chunkSize, long retryWindowMs) {
        // HTTP/2 would put every range on one connection and defeat the parallel requests
        OkHttpClient.Builder cb = base.newBuilder()
                .protocols(Collections.singletonList(Protocol.HTTP_1_1))
                .connectTimeout(20, TimeUnit.SECONDS)
                .readTimeout(60, TimeUnit.SECONDS);
        // The jar would overwrite an explicit Cookie header
        if (headers.get("Cookie") != null) cb.cookieJar(CookieJar.NO_COOKIES);
        this.client = cb.build();
        this.url = url;
        this.headers = headers.newBuilder().set("Accept-Encoding", "identity").build();
        this.progress = progress;
        this.chunkSize = chunkSize;
        this.retryWindowMs = retryWindowMs;
    }

    boolean isCancelled() {
        return cancelled;
    }

    long bytesDone() {
        synchronized (lock) {
            return done;
        }
    }

    void cancel() {
        cancelled = true;
        stop(new IOException("Cancelled"));
    }

    void download(File out) throws IOException {
        OPEN_CONNECTIONS.incrementAndGet();
        try {
            fetch(out);
        } finally {
            OPEN_CONNECTIONS.decrementAndGet();
        }
    }

    private void fetch(File out) throws IOException {
        try (RandomAccessFile raf = new RandomAccessFile(out, "rw")) {
            raf.setLength(0);
            file = raf.getChannel();
            Response first = probe();
            Matcher range = CONTENT_RANGE.matcher(first.header("Content-Range", ""));
            if (first.code() == 206 && range.find() && "0".equals(range.group(1))) {
                downloadChunks(first, Long.parseLong(range.group(2)));
            } else if (first.code() == 200) {
                downloadWhole(first);
            } else {
                // Some servers reject a Range request but serve the plain one
                first.close();
                downloadWhole(null);
            }
        }
        if (bytesDone() == 0) throw new IOException("Empty response");
    }

    private Response probe() throws IOException {
        for (int tries = 1; ; tries++) {
            try {
                return execute("bytes=0-" + (chunkSize - 1));
            } catch (IOException e) {
                retryOrThrow(e, tries);
            }
        }
    }

    /** Server without Range support: one stream, and a drop means starting over. */
    private void downloadWhole(Response response) throws IOException {
        for (int tries = 1; ; tries++) {
            try (Response res = response != null ? response : execute(null)) {
                if (!res.isSuccessful()) throw new HttpException(res.code());
                synchronized (lock) {
                    done = 0;
                    total = res.body().contentLength();
                }
                file.truncate(0);
                copy(res, new long[] {0, Long.MAX_VALUE});
                return;
            } catch (IOException e) {
                retryOrThrow(e, tries);
                response = null;
            }
        }
    }

    private void retryOrThrow(IOException e, int tries) throws IOException {
        int code = e instanceof HttpException ? ((HttpException) e).code : 0;
        boolean permanent = code >= 400 && code < 500 && code != 408 && code != 429;
        if (permanent || e instanceof FatalException || retryWindowMs == 0 || tries >= MAX_TRIES) throw e;
        pause(tries);
    }

    private void downloadChunks(Response first, long size) throws IOException {
        // Skips the redirect for the remaining ranges
        url = first.request().url().toString();
        for (long start = 0; start < size; start += chunkSize) {
            queue.add(new long[] {start, Math.min(start + chunkSize, size)});
        }
        long[] firstChunk = queue.poll();
        synchronized (lock) {
            total = size;
            lastProgress = now();
            workers = 1;
            addWorkers();
        }
        work(firstChunk, first);
        synchronized (lock) {
            while (workers > 0) {
                try {
                    lock.wait();
                } catch (InterruptedException e) {
                    cancel();
                }
            }
            if (failure != null) throw failure;
            if (done != total) throw new IOException("Incomplete file");
        }
    }

    /** Call with the lock held. Runs again at every range, so a file speeds up when others finish. */
    private void addWorkers() {
        while (!parallelRefused && workers < CONNECTIONS && !queue.isEmpty()
                && OPEN_CONNECTIONS.getAndUpdate(n -> n < MAX_TOTAL_CONNECTIONS ? n + 1 : n) < MAX_TOTAL_CONNECTIONS) {
            new Thread(() -> work(null, null), "mori-chunk").start();
            workers++;
        }
    }

    /** Call with the lock held. The last worker's connection is the one download() counts. */
    private void leave() {
        if (--workers > 0) OPEN_CONNECTIONS.decrementAndGet();
        lock.notifyAll();
    }

    private void work(long[] chunk, Response response) {
        int httpErrors = 0;
        int drops = 0;
        try {
            while (true) {
                if (chunk == null) {
                    synchronized (lock) {
                        // Newer downloads need a connection too
                        boolean overLimit = workers > 1 && OPEN_CONNECTIONS.get() > MAX_TOTAL_CONNECTIONS;
                        chunk = overLimit ? null : queue.poll();
                        if (chunk == null) {
                            leave();
                            return;
                        }
                        addWorkers();
                    }
                }
                long before = chunk[0];
                try (Response res = response != null ? response : execute("bytes=" + chunk[0] + "-" + (chunk[1] - 1))) {
                    checkRange(res, chunk[0]);
                    copy(res, chunk);
                    if (chunk[0] == before) throw new IOException("Empty range");
                    if (chunk[0] == chunk[1]) chunk = null;
                    httpErrors = 0;
                    drops = 0;
                } catch (FatalException e) {
                    throw e;
                } catch (HttpException e) {
                    synchronized (lock) {
                        // The server may refuse parallel connections: leave the range to the others
                        if (workers > 1) {
                            parallelRefused = true;
                            queue.addFirst(chunk);
                            leave();
                            return;
                        }
                    }
                    if (retryWindowMs == 0 || ++httpErrors >= MAX_TRIES) throw e;
                    pause(httpErrors);
                } catch (IOException e) {
                    if (chunk[0] > before) drops = 0;
                    synchronized (lock) {
                        if (now() - lastProgress >= retryWindowMs) throw new FatalException("Network connection lost");
                    }
                    pause(++drops);
                }
                response = null;
            }
        } catch (Throwable e) {
            stop(e instanceof IOException ? (IOException) e : new IOException(e));
            synchronized (lock) {
                leave();
            }
        }
    }

    private void checkRange(Response res, long start) throws IOException {
        if (res.code() != 206) throw new HttpException(res.code());
        Matcher m = CONTENT_RANGE.matcher(res.header("Content-Range", ""));
        if (!m.find() || Long.parseLong(m.group(1)) != start || Long.parseLong(m.group(2)) != total) {
            throw new FatalException("File changed on the server");
        }
    }

    private Response execute(String range) throws IOException {
        Request.Builder rb = new Request.Builder().url(url).headers(headers);
        if (range != null) rb.header("Range", range);
        Call call = client.newCall(rb.build());
        calls.put(Thread.currentThread(), call);
        // stop() may have run just before the call was registered
        if (stopped) call.cancel();
        return call.execute();
    }

    private void copy(Response res, long[] chunk) throws IOException {
        byte[] buf = new byte[64 * 1024];
        InputStream in = res.body().byteStream();
        while (chunk[0] < chunk[1]) {
            int n = in.read(buf, 0, (int) Math.min(buf.length, chunk[1] - chunk[0]));
            if (n == -1) return;
            try {
                ByteBuffer bytes = ByteBuffer.wrap(buf, 0, n);
                long at = chunk[0];
                while (bytes.hasRemaining()) at += file.write(bytes, at);
            } catch (IOException e) {
                throw new FatalException("Could not write file: " + e.getMessage());
            }
            chunk[0] += n;
            addProgress(n);
        }
    }

    private void addProgress(int n) {
        synchronized (lock) {
            done += n;
            lastProgress = now();
            // Throttled so the WebView is not flooded with one call per buffer
            if (lastProgress - lastReport < 250) return;
            lastReport = lastProgress;
            progress.update(done, total);
        }
    }

    private void stop(IOException reason) {
        synchronized (lock) {
            if (failure == null) failure = reason;
            stopped = true;
            lock.notifyAll();
        }
        for (Call call : calls.values()) call.cancel();
    }

    /** Waits 1, 2, 4, then 8 seconds between tries. */
    private void pause(int tries) throws IOException {
        long until = now() + (1000L << Math.min(tries - 1, 3));
        synchronized (lock) {
            try {
                for (long left; !stopped && (left = until - now()) > 0; ) lock.wait(left);
            } catch (InterruptedException e) {
                throw new FatalException("Interrupted");
            }
            if (stopped) throw failure;
        }
    }

    private static long now() {
        return TimeUnit.NANOSECONDS.toMillis(System.nanoTime());
    }
}
