package com.mori.downloader;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

import java.net.InetAddress;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;

public class NativeHttpTest {
    @Test
    public void forceIpv4DropsIpv6UnlessNothingElseIsLeft() throws Exception {
        InetAddress v6 = InetAddress.getByName("2001:db8::1");
        InetAddress v4 = InetAddress.getByName("192.0.2.1");
        List<InetAddress> both = Arrays.asList(v6, v4);
        assertEquals(both, NativeHttp.pickAddresses(both, false));
        assertEquals(Collections.singletonList(v4), NativeHttp.pickAddresses(both, true));
        assertEquals(Collections.singletonList(v6), NativeHttp.pickAddresses(Collections.singletonList(v6), true));
    }
}
