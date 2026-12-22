package com.mori.downloader;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import org.junit.After;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.BufferedReader;
import java.io.File;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.file.Files;
import java.util.List;
import java.util.Random;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

import okhttp3.Headers;
import okhttp3.OkHttpClient;

public class ChunkedDownloaderTest {
    private static final int CHUNK = 100_000;

    @Rule public TemporaryFolder tmp = new TemporaryFolder();

    private final byte[] data = new byte[CHUNK * 7 + 123];
    private final List<String> ranges = new CopyOnWriteArrayList<>();
    private final AtomicInteger open = new AtomicInteger();
    private final AtomicInteger peak = new AtomicInteger();
    private ServerSocket server;
    private volatile boolean supportsRange = true;
    private volatile boolean rejectRange;
    private volatile int maxParallel = 100;
    private volatile int dropsLeft;
    private volatile int delayMs = 20;

    @Before
    public void startServer() throws IOException {
        new Random(1).nextBytes(data);
        server = new ServerSocket(0, 50, InetAddress.getByName("127.0.0.1"));
        Thread t = new Thread(() -> {
            while (!server.isClosed()) {
                try {
                    Socket s = server.accept();
                    new Thread(() -> serve(s)).start();
                } catch (IOException ignored) {}
            }
        });
        t.setDaemon(true);
        t.start();
    }

    @After
    public void stopServer() throws IOException {
        assertEquals("every connection is given back", 0, ChunkedDownloader.OPEN_CONNECTIONS.get());
        server.close();
    }

    private void serve(Socket socket) {
        int now = open.incrementAndGet();
        peak.accumulateAndGet(now, Math::max);
        try (Socket s = socket) {
            BufferedReader in = new BufferedReader(new InputStreamReader(s.getInputStream()));
            String range = null;
            for (String line; (line = in.readLine()) != null && !line.isEmpty(); ) {
                if (line.toLowerCase().startsWith("range: bytes=")) range = line.substring(13);
            }
            OutputStream out = s.getOutputStream();
            Thread.sleep(delayMs);
            if (now > maxParallel || (rejectRange && range != null)) {
                out.write("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes());
                return;
            }
            int from = 0, to = data.length;
            String head = "HTTP/1.1 200 OK\r\n";
            if (range != null && supportsRange) {
                ranges.add(range);
                String[] p = range.split("-");
                from = Integer.parseInt(p[0]);
                to = Math.min(data.length, Integer.parseInt(p[1]) + 1);
                head = "HTTP/1.1 206 Partial Content\r\nContent-Range: bytes " + from + "-" + (to - 1) + "/" + data.length + "\r\n";
            }
            out.write((head + "Content-Length: " + (to - from) + "\r\nConnection: close\r\n\r\n").getBytes());
            boolean drop;
            synchronized (this) {
                drop = dropsLeft > 0 && from > 0;
                if (drop) dropsLeft--;
            }
            out.write(data, from, drop ? (to - from) / 2 : to - from);
        } catch (Exception ignored) {
        } finally {
            open.decrementAndGet();
        }
    }

    private ChunkedDownloader downloader(long retryWindowMs) {
        return new ChunkedDownloader(new OkHttpClient(), "http://127.0.0.1:" + server.getLocalPort() + "/f",
                new Headers.Builder().build(), (done, total, resumable) -> {}, CHUNK, retryWindowMs);
    }

    private void assertDownloads() throws IOException {
        File out = tmp.newFile();
        Files.write(out.toPath(), new byte[data.length * 2]); // stale content must not survive
        downloader(10_000).download(out, null);
        assertArrayEquals(data, Files.readAllBytes(out.toPath()));
    }

    @Test
    public void downloadsRangesInParallel() throws IOException {
        assertDownloads();
        assertEquals(8, ranges.size());
        assertTrue("peak " + peak.get(), peak.get() >= 2);
    }

    @Test(timeout = 20000)
    public void downloadsShareTheConnectionLimit() throws Exception {
        delayMs = 100;
        List<Throwable> errors = new CopyOnWriteArrayList<>();
        Thread[] files = new Thread[6];
        for (int i = 0; i < files.length; i++) {
            files[i] = new Thread(() -> {
                try { assertDownloads(); } catch (Throwable e) { errors.add(e); }
            });
            files[i].start();
        }
        Thread.sleep(350); // extra connections step back at their next range
        int most = 0;
        for (Thread t : files) {
            while (t.isAlive()) {
                most = Math.max(most, ChunkedDownloader.OPEN_CONNECTIONS.get());
                Thread.sleep(2);
            }
        }
        assertEquals(errors.toString(), 0, errors.size());
        assertEquals(ChunkedDownloader.MAX_TOTAL_CONNECTIONS, most);
    }

    @Test
    public void droppedRangeContinuesFromTheMissingByte() throws IOException {
        dropsLeft = 1;
        assertDownloads();
        assertEquals(9, ranges.size());
        assertTrue(ranges.toString(), ranges.stream().anyMatch(r -> Integer.parseInt(r.split("-")[0]) % CHUNK == CHUNK / 2));
    }

    @Test
    public void serverThatRefusesParallelConnectionsStillWorks() throws IOException {
        maxParallel = 1;
        assertDownloads();
    }

    @Test
    public void serverWithoutRangeSupportStillWorks() throws IOException {
        supportsRange = false;
        assertDownloads();
    }

    @Test
    public void serverThatRejectsRangeStillWorks() throws IOException {
        rejectRange = true;
        assertDownloads();
    }

    @Test
    public void givesUpWhenTheConnectionStaysDown() throws IOException {
        dropsLeft = Integer.MAX_VALUE;
        try {
            downloader(0).download(tmp.newFile(), null);
            fail("expected a failure");
        } catch (IOException e) {
            assertEquals("Network connection lost", e.getMessage());
        }
    }

    @Test(timeout = 5000)
    public void cancelStopsTheDownload() throws Exception {
        delayMs = 2000;
        ChunkedDownloader d = downloader(10_000);
        new Thread(() -> {
            try { Thread.sleep(200); } catch (InterruptedException ignored) {}
            d.cancel();
        }).start();
        long start = System.currentTimeMillis();
        try {
            d.download(tmp.newFile(), null);
            fail("expected a failure");
        } catch (IOException e) {
            assertTrue(d.isCancelled());
            assertTrue(System.currentTimeMillis() - start < 1500);
        }
    }

    @Test(timeout = 20000)
    public void continuesFromTheSavedStateInANewDownloader() throws Exception {
        File out = tmp.newFile();
        File state = new File(out.getPath() + ".part");
        dropsLeft = Integer.MAX_VALUE;
        try {
            downloader(0).download(out, state);
            fail("expected a failure");
        } catch (IOException expected) {}
        assertTrue(state.exists());

        dropsLeft = 0;
        ranges.clear();
        long before = out.length();
        downloader(10_000).download(out, state);
        assertTrue(before > 0);
        assertArrayEquals(data, Files.readAllBytes(out.toPath()));
        assertTrue(ranges.toString(), ranges.stream().noneMatch(r -> r.startsWith("0-")));

        // Finished, but the app was closed before it renamed the file
        ranges.clear();
        downloader(10_000).download(out, state);
        assertEquals(0, ranges.size());
    }

    @Test
    public void brokenStateStartsOver() throws IOException {
        File out = tmp.newFile();
        File state = new File(out.getPath() + ".part");
        for (String text : new String[] {"", "abc", data.length + "\n5-2", data.length + "\n100-" + data.length}) {
            Files.write(out.toPath(), new byte[0]);
            Files.write(state.toPath(), text.getBytes());
            downloader(10_000).download(out, state);
            assertArrayEquals(text, data, Files.readAllBytes(out.toPath()));
        }
    }

    @Test
    public void aFileThatChangedOnTheServerIsNotMixed() throws IOException {
        File out = tmp.newFile();
        File state = new File(out.getPath() + ".part");
        Files.write(out.toPath(), new byte[CHUNK]);
        Files.write(state.toPath(), ((data.length + 1) + "\n" + CHUNK + "-" + (data.length + 1)).getBytes());
        try {
            downloader(0).download(out, state);
            fail("expected a failure");
        } catch (IOException e) {
            assertEquals("File changed on the server", e.getMessage());
        }
    }
}
