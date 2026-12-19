package com.mori.downloader;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class MediaPathsTest {
    private static String sub(String folder) {
        return MediaPaths.downloadsSubfolder(MediaPaths.cleanFolder(folder));
    }

    @Test
    public void customFolderWithoutAllFilesGoesUnderDownloadMori() {
        assertEquals("Mori/Foo", sub("Foo"));
        assertEquals("Mori/Foo", sub("/Foo"));
        assertEquals("Mori/Foo", sub("/storage/emulated/0/Foo"));
        assertEquals("Mori/Foo/Bar", sub("Foo/Bar"));
    }

    @Test
    public void downloadPathsStayUnderDownload() {
        assertEquals("Foo", sub("Download/Foo"));
        assertEquals("Foo", sub("download//Foo"));
        assertEquals("Mori", sub("Download"));
        assertEquals("Mori", sub("Download/"));
    }

    @Test
    public void emptyFolderUsesMori() {
        assertEquals("Mori", sub(null));
        assertEquals("Mori", sub(""));
        assertEquals("Mori", sub("   "));
    }
}
