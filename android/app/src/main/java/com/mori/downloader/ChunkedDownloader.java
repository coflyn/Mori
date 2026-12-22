package com.mori.downloader;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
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

/** Downloads one file as parallel byte ranges and retries only the missing bytes. */
final class ChunkedDownloader {
    interface Progress {
        /** total is -1 when the server does not say. */
        void update(long done, long total, boolean resumable);
    }

    private static final int CONNECTIONS = 3;
    static final int MAX_TOTAL_CONNECTIONS = 8;
    static final AtomicInteger OPEN_CONNECTIONS = new AtomicInteger();
    private static final int MAX_TRIES = 3;
    private static final int DEFAULT_CHUNK = 10 * 1024 * 1024;
    private static final long DEFAULT_RETRY_WINDOW_MS = 120_000;
    private static final int STATE_INTERVAL_MS = 2000;
    private static final Pattern CONTENT_RANGE = Pattern.compile("bytes (\\d+)-\\d+/(\\d+)");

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
    private final ArrayDeque<long[]> queue = new ArrayDeque<>(); // {next byte, end}
    private final List<long[]> chunks = new ArrayList<>();
    private String url;
    private FileChannel file;
    private File state;
    private long lastSave;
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

    /** state lists the missing ranges. A later call with the same two files continues there; null turns that off. */
    void download(File out, File state) throws IOException {
        this.state = state;
        OPEN_CONNECTIONS.incrementAndGet();
        try {
            fetch(out);
        } finally {
            OPEN_CONNECTIONS.decrementAndGet();
        }
    }

    private void fetch(File out) throws IOException {
        try (RandomAccessFile raf = new RandomAccessFile(out, "rw")) {
            file = raf.getChannel();
            if (loadState(raf.length())) {
                downloadChunks(null);
                return;
            }
            if (state != null) state.delete();
            raf.setLength(0);
            Response first = probe();
            Matcher range = CONTENT_RANGE.matcher(first.header("Content-Range", ""));
            if (first.code() == 206 && range.find() && "0".equals(range.group(1))) {
                url = first.request().url().toString();
                total = Long.parseLong(range.group(2));
                for (long start = 0; start < total; start += chunkSize) {
                    chunks.add(new long[] {start, Math.min(start + chunkSize, total)});
                }
                downloadChunks(first);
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

    private void downloadChunks(Response first) throws IOException {
        long[] firstChunk;
        synchronized (lock) {
            queue.addAll(chunks);
            firstChunk = queue.poll();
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
            saveState();
            if (failure != null) throw failure;
            if (done != total) throw new IOException("Incomplete file");
        }
    }

    private boolean loadState(long fileLength) {
        if (state == null || !state.exists()) return false;
        try (BufferedReader in = new BufferedReader(new FileReader(state))) {
            long size = Long.parseLong(in.readLine());
            long missing = 0;
            for (String line; (line = in.readLine()) != null; ) {
                String[] p = line.split("-");
                long[] chunk = {Long.parseLong(p[0]), Long.parseLong(p[1])};
                if (chunk[0] < 0 || chunk[0] >= chunk[1] || chunk[1] > size) throw new IOException("Bad range");
                chunks.add(chunk);
                missing += chunk[1] - chunk[0];
            }
            if (size <= 0 || fileLength < size - missing) throw new IOException("Bad size");
            total = size;
            done = size - missing;
            return true;
        } catch (IOException | RuntimeException e) {
            chunks.clear();
            return false;
        }
    }

    /** Call with the lock held. */
    private void saveState() {
        if (state == null) return;
        lastSave = now();
        StringBuilder sb = new StringBuilder().append(total);
        for (long[] c : chunks) {
            if (c[0] < c[1]) sb.append('\n').append(c[0]).append('-').append(c[1]);
        }
        File next = new File(state.getPath() + ".tmp");
        try {
            // The data must reach the disk before the state that says it is there
            file.force(false);
            try (FileOutputStream os = new FileOutputStream(next)) {
                os.write(sb.toString().getBytes());
            }
            next.renameTo(state);
        } catch (IOException ignored) {}
    }

    /** Call with the lock held. */
    private void addWorkers() {
        while (!parallelRefused && workers < CONNECTIONS && !queue.isEmpty()
                && OPEN_CONNECTIONS.getAndUpdate(n -> n < MAX_TOTAL_CONNECTIONS ? n + 1 : n) < MAX_TOTAL_CONNECTIONS) {
            new Thread(() -> work(null, null), "mori-chunk").start();
            workers++;
        }
    }

    /** Call with the lock held. */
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
            addProgress(chunk, n);
        }
    }

    private void addProgress(long[] chunk, int n) {
        synchronized (lock) {
            chunk[0] += n;
            done += n;
            lastProgress = now();
            boolean resumable = !chunks.isEmpty();
            if (resumable && lastProgress - lastSave >= STATE_INTERVAL_MS) saveState();
            if (lastProgress - lastReport < 250) return;
            lastReport = lastProgress;
            progress.update(done, total, resumable);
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
