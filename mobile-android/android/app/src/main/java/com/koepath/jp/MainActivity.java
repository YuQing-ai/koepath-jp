package com.koepath.jp;

import android.content.Context;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

public class MainActivity extends BridgeActivity {

    private static final String TAG = "KoePathMedia";
    private static final String MEDIA_PREFIX = "/_koepath_media_/";
    private static final String MEDIA_ROOT_NAME = "koepath_media";
    // Return exact ByteArrayInputStream for chunks <= 8 MB to avoid Chromium WebView
    // InputStream wrapper bugs on 206 Partial Content responses.
    private static final long MAX_BUFFERED_RANGE_BYTES = 8L * 1024L * 1024L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (this.bridge != null) {
            this.bridge.setWebViewClient(new RangeMediaWebViewClient(this.bridge, this));
        }
    }

    private static class RangeMediaWebViewClient extends BridgeWebViewClient {

        private final Context appContext;
        private final Bridge bridgeRef;

        RangeMediaWebViewClient(Bridge bridge, Context context) {
            super(bridge);
            this.bridgeRef = bridge;
            this.appContext = context.getApplicationContext();
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request != null ? request.getUrl() : null;
            String path = uri != null ? uri.getPath() : null;
            if (path != null && path.startsWith(MEDIA_PREFIX) && isAppOrigin(uri) && !request.isForMainFrame()) {
                return serveLocalMedia(path, request);
            }
            return super.shouldInterceptRequest(view, request);
        }

        private boolean isAppOrigin(Uri uri) {
            String host = uri.getHost();
            if (host == null) {
                return false;
            }
            if ("localhost".equalsIgnoreCase(host)) {
                return true;
            }
            String localUrl = bridgeRef.getLocalUrl();
            if (localUrl == null) {
                return false;
            }
            Uri appOrigin = Uri.parse(localUrl);
            String appScheme = appOrigin.getScheme();
            String appHost = appOrigin.getHost();
            return (
                appScheme != null &&
                appHost != null &&
                appScheme.equalsIgnoreCase(uri.getScheme()) &&
                appHost.equalsIgnoreCase(host)
            );
        }

        private WebResourceResponse serveLocalMedia(String path, WebResourceRequest request) {
            String rel = path.substring(MEDIA_PREFIX.length());
            if (rel.isEmpty() || rel.indexOf('\0') >= 0 || rel.indexOf('\\') >= 0 || hasParentSegment(rel)) {
                return buildEmptyResponse(403, "Forbidden", "text/plain", null);
            }

            File target;
            try {
                File rootDir = new File(appContext.getFilesDir(), MEDIA_ROOT_NAME).getCanonicalFile();
                target = new File(rootDir, rel).getCanonicalFile();
                String rootPrefix = rootDir.getPath().endsWith(File.separator)
                    ? rootDir.getPath()
                    : rootDir.getPath() + File.separator;
                if (!target.getPath().startsWith(rootPrefix) || !target.isFile() || !target.canRead()) {
                    return buildEmptyResponse(404, "Not Found", "text/plain", null);
                }
            } catch (IOException e) {
                return buildEmptyResponse(404, "Not Found", "text/plain", null);
            }

            String mime = guessMimeType(target.getName());
            long fileLen = target.length();

            Map<String, String> headers = new HashMap<>();
            headers.put("Accept-Ranges", "bytes");
            headers.put("Cache-Control", "no-store");
            headers.put("Access-Control-Allow-Origin", "*");
            headers.put("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
            headers.put("Access-Control-Allow-Headers", "Range, Content-Type");
            headers.put("Access-Control-Expose-Headers", "Accept-Ranges, Content-Range, Content-Length");

            String method = request.getMethod();
            if ("OPTIONS".equalsIgnoreCase(method)) {
                return buildEmptyResponse(204, "No Content", "text/plain", headers);
            }
            if ("HEAD".equalsIgnoreCase(method)) {
                headers.put("Content-Length", String.valueOf(fileLen));
                return new WebResourceResponse(mime, null, 200, "OK", headers, new ByteArrayInputStream(new byte[0]));
            }

            String rangeHeader = findHeaderIgnoreCase(request.getRequestHeaders(), "Range");
            if (rangeHeader != null && rangeHeader.toLowerCase(Locale.US).startsWith("bytes=")) {
                long[] bounds = parseRange(rangeHeader.substring(6).trim(), fileLen);
                if (bounds == null) {
                    Map<String, String> errHeaders = new HashMap<>(headers);
                    errHeaders.put("Content-Range", "bytes */" + fileLen);
                    return buildEmptyResponse(416, "Range Not Satisfiable", "text/plain", errHeaders);
                }
                long start = bounds[0];
                long end = bounds[1];
                long chunkLen = end - start + 1;
                headers.put("Content-Range", "bytes " + start + "-" + end + "/" + fileLen);
                headers.put("Content-Length", String.valueOf(chunkLen));

                if (chunkLen <= MAX_BUFFERED_RANGE_BYTES) {
                    RandomAccessFile raf = null;
                    try {
                        byte[] buf = new byte[(int) chunkLen];
                        raf = new RandomAccessFile(target, "r");
                        raf.seek(start);
                        raf.readFully(buf);
                        return new WebResourceResponse(mime, null, 206, "Partial Content", headers, new ByteArrayInputStream(buf));
                    } catch (IOException e) {
                        Log.e(TAG, "Range read failed for " + target.getPath(), e);
                        return buildEmptyResponse(500, "Internal Server Error", "text/plain", null);
                    } finally {
                        if (raf != null) {
                            try { raf.close(); } catch (IOException ignored) {}
                        }
                    }
                }

                FileInputStream fis = null;
                try {
                    fis = new FileInputStream(target);
                    fis.getChannel().position(start);
                    return new WebResourceResponse(mime, null, 206, "Partial Content", headers, new BoundedInputStream(fis, chunkLen));
                } catch (IOException e) {
                    Log.e(TAG, "Large range stream failed for " + target.getPath(), e);
                    closeQuietly(fis);
                    return buildEmptyResponse(500, "Internal Server Error", "text/plain", null);
                }
            }

            headers.put("Content-Length", String.valueOf(fileLen));
            FileInputStream fis = null;
            try {
                fis = new FileInputStream(target);
                return new WebResourceResponse(mime, null, 200, "OK", headers, fis);
            } catch (IOException e) {
                Log.e(TAG, "Full read failed for " + target.getPath(), e);
                closeQuietly(fis);
                return buildEmptyResponse(500, "Internal Server Error", "text/plain", null);
            }
        }

        private static boolean hasParentSegment(String rel) {
            for (String seg : rel.split("/")) {
                if ("..".equals(seg)) {
                    return true;
                }
            }
            return false;
        }

        private static String findHeaderIgnoreCase(Map<String, String> headers, String name) {
            if (headers == null) {
                return null;
            }
            for (Map.Entry<String, String> entry : headers.entrySet()) {
                if (entry.getKey() != null && entry.getKey().equalsIgnoreCase(name)) {
                    return entry.getValue();
                }
            }
            return null;
        }

        private static long[] parseRange(String spec, long fileLen) {
            if (fileLen <= 0 || spec.isEmpty()) {
                return null;
            }
            String first = spec.split(",", 2)[0].trim();
            String[] parts = first.split("-", -1);
            if (parts.length != 2) {
                return null;
            }
            String startStr = parts[0].trim();
            String endStr = parts[1].trim();
            try {
                long start;
                long end;
                if (startStr.isEmpty()) {
                    if (endStr.isEmpty()) {
                        return null;
                    }
                    long suffix = Long.parseLong(endStr);
                    if (suffix <= 0) {
                        return null;
                    }
                    start = Math.max(0, fileLen - suffix);
                    end = fileLen - 1;
                } else {
                    start = Long.parseLong(startStr);
                    end = endStr.isEmpty() ? fileLen - 1 : Long.parseLong(endStr);
                }
                if (end >= fileLen) {
                    end = fileLen - 1;
                }
                if (start < 0 || start >= fileLen || start > end) {
                    return null;
                }
                return new long[] { start, end };
            } catch (NumberFormatException e) {
                return null;
            }
        }

        private static String guessMimeType(String filename) {
            String lower = filename.toLowerCase(Locale.US);
            if (lower.endsWith(".pdf")) return "application/pdf";
            if (lower.endsWith(".mp3")) return "audio/mpeg";
            if (lower.endsWith(".m4a")) return "audio/mp4";
            if (lower.endsWith(".ogg")) return "audio/ogg";
            if (lower.endsWith(".wav")) return "audio/wav";
            if (lower.endsWith(".webm")) return "audio/webm";
            if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
            if (lower.endsWith(".png")) return "image/png";
            if (lower.endsWith(".json")) return "application/json";
            return "application/octet-stream";
        }

        private static WebResourceResponse buildEmptyResponse(int code, String reason, String mime, Map<String, String> headers) {
            Map<String, String> finalHeaders = headers != null ? headers : new HashMap<>();
            finalHeaders.put("Cache-Control", "no-store");
            return new WebResourceResponse(mime, "UTF-8", code, reason, finalHeaders, new ByteArrayInputStream(new byte[0]));
        }

        private static void closeQuietly(InputStream is) {
            if (is != null) {
                try {
                    is.close();
                } catch (IOException ignored) {}
            }
        }
    }

    private static class BoundedInputStream extends InputStream {

        private final InputStream delegate;
        private long remaining;

        BoundedInputStream(InputStream delegate, long length) {
            this.delegate = delegate;
            this.remaining = length;
        }

        @Override
        public int read() throws IOException {
            if (remaining <= 0) {
                return -1;
            }
            int b = delegate.read();
            if (b >= 0) {
                remaining--;
            }
            return b;
        }

        @Override
        public int read(byte[] buffer, int off, int len) throws IOException {
            if (remaining <= 0) {
                return -1;
            }
            int toRead = (int) Math.min(len, remaining);
            int read = delegate.read(buffer, off, toRead);
            if (read > 0) {
                remaining -= read;
            }
            return read;
        }

        @Override
        public long skip(long n) throws IOException {
            if (remaining <= 0 || n <= 0) {
                return 0;
            }
            long skipped = delegate.skip(Math.min(n, remaining));
            if (skipped > 0) {
                remaining -= skipped;
            }
            return skipped;
        }

        @Override
        public int available() throws IOException {
            int avail = delegate.available();
            return (int) Math.min(avail, remaining);
        }

        @Override
        public void close() throws IOException {
            delegate.close();
        }
    }
}
