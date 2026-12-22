package com.blake.metroidweather;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;

/** Minimal HTTPS GET used by both the UI bridge and the background alert job. */
final class Http {
    /** NWS asks API clients to identify themselves with a User-Agent. */
    static final String UA = "MetroidWeather/1.0 (Android; personal weather app)";

    static final class Result {
        final int code;
        final String body;

        Result(int code, String body) {
            this.code = code;
            this.body = body;
        }
    }

    private Http() {
    }

    static final class Bin {
        final int code;
        final byte[] data;

        Bin(int code, byte[] data) {
            this.code = code;
            this.data = data;
        }
    }

    /** Binary GET that reports the status code (model data). */
    static Bin bin(String url, int connectMs, int readMs) throws Exception {
        return bin(url, connectMs, readMs, null);
    }

    /** Binary GET of byte ranges ("a-b,c-d") of a big model file; 206 Partial Content counts as success. */
    static Bin bin(String url, int connectMs, int readMs, String range) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(connectMs);
        c.setReadTimeout(readMs);
        c.setInstanceFollowRedirects(true);
        c.setRequestProperty("User-Agent", UA);
        if (range != null && !range.isEmpty()) c.setRequestProperty("Range", "bytes=" + range);
        try {
            int code = c.getResponseCode();
            if (code != 200 && !(code == 206 && range != null)) return new Bin(code, null);
            InputStream in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            in.close();
            return new Bin(code, out.toByteArray());
        } finally {
            c.disconnect();
        }
    }

    /** Raw bytes (for images); null when the server does not answer 200. */
    static byte[] bytes(String url, int connectMs, int readMs) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(connectMs);
        c.setReadTimeout(readMs);
        c.setRequestProperty("User-Agent", UA);
        try {
            if (c.getResponseCode() != 200) return null;
            InputStream in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            in.close();
            return out.toByteArray();
        } finally {
            c.disconnect();
        }
    }

    static Result get(String url) throws Exception {
        return get(url, 15000, 30000);
    }

    static Result get(String url, int connectMs, int readMs) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(connectMs);
        c.setReadTimeout(readMs);
        c.setInstanceFollowRedirects(true);
        c.setRequestProperty("User-Agent", UA);
        c.setRequestProperty("Accept", "application/geo+json,application/json;q=0.9,*/*;q=0.8");
        try {
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            String body = "";
            if (in != null) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                in.close();
                Charset cs = StandardCharsets.UTF_8;
                String ct = c.getContentType();
                if (ct != null && ct.toLowerCase().contains("8859")) cs = StandardCharsets.ISO_8859_1;
                body = new String(out.toByteArray(), cs);
            }
            return new Result(code, body);
        } finally {
            c.disconnect();
        }
    }
}
