package com.apayush.ayushvd;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.yausername.ffmpeg.FFmpeg;
import com.yausername.youtubedl_android.YoutubeDL;
import com.yausername.youtubedl_android.YoutubeDLException;
import com.yausername.youtubedl_android.YoutubeDLRequest;
import com.yausername.youtubedl_android.YoutubeDLResponse;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import kotlin.Unit;
import kotlin.jvm.functions.Function3;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "AyushNativeEngine")
public class AyushNativeEnginePlugin extends Plugin {
    private static final int MAX_COOKIES_BYTES = 512 * 1024;
    private static final String[] VIDEO_VALUES = {"360", "480", "720", "1080", "1440", "2160"};
    private static final String[] VIDEO_LABELS = {"360p", "480p", "720p HD", "1080p Full HD", "1440p 2K", "2160p 4K"};
    private static final int[] VIDEO_HEIGHTS = {360, 480, 720, 1080, 1440, 2160};
    private static final String[] AUDIO_VALUES = {"64", "128", "192", "256", "320"};
    private static final int[] AUDIO_KBPS = {64, 128, 192, 256, 320};
    private static final Pattern BYTES_LINE_PATTERN = Pattern.compile("AYUSH_PROG\\|([^|]*)\\|([^|]*)\\|([^|]*)\\|([^|]*)\\|([^|]*)\\|([^|\\r\\n]*)");

    private final ExecutorService executor = Executors.newCachedThreadPool();
    private final Map<String, ActiveJobState> activeJobs = new ConcurrentHashMap<>();
    private final Object initLock = new Object();
    private volatile boolean engineInitialized = false;

    private static class ActiveJobState {
        final String jobId;
        final AtomicBoolean canceled = new AtomicBoolean(false);
        volatile HttpURLConnection activeConn = null;
        volatile JSObject lastSnapshot = new JSObject();

        ActiveJobState(String jobId) {
            this.jobId = jobId;
        }
    }

    private void ensureEngineInitialized() throws YoutubeDLException {
        if (engineInitialized) return;
        synchronized (initLock) {
            if (!engineInitialized) {
                Context ctx = getContext().getApplicationContext();
                YoutubeDL.getInstance().init(ctx);
                FFmpeg.getInstance().init(ctx);
                engineInitialized = true;
            }
        }
    }

    @PluginMethod
    public void getEngines(PluginCall call) {
        JSArray engines = new JSArray();

        JSObject primary = new JSObject();
        primary.put("id", "yt-dlp-android");
        primary.put("name", "On-Device Extractor (yt-dlp)");
        primary.put("role", "primary");
        primary.put("configured", true);
        primary.put("status", "online");
        primary.put("description", "Runs directly on your Android device IP using embedded yt-dlp + FFmpeg.");
        JSArray platforms = new JSArray(Arrays.asList("YouTube", "Facebook", "TikTok", "Instagram", "X (Twitter)", "Reddit", "Vimeo"));
        primary.put("supportedPlatforms", platforms);
        engines.put(primary);

        JSObject direct = new JSObject();
        direct.put("id", "direct-http");
        direct.put("name", "Direct Stream Engine");
        direct.put("role", "primary");
        direct.put("configured", true);
        direct.put("status", "online");
        direct.put("description", "Streams direct MP4, MP3, WebM, and M4A media links straight to phone Downloads.");
        direct.put("supportedPlatforms", new JSArray(Arrays.asList("Direct Media URLs")));
        engines.put(direct);

        JSObject res = new JSObject();
        res.put("engines", engines);
        call.resolve(res);
    }

    @PluginMethod
    public void inspect(PluginCall call) {
        final String rawUrl = call.getString("url", "");
        final String cookiesText = call.getString("cookiesText", null);
        final String proxyUrl = call.getString("proxyUrl", null);

        executor.execute(() -> {
            File tempCookie = null;
            try {
                String cleanUrl = validatePublicHttpUrl(rawUrl);
                String validProxy = validateProxyUrl(proxyUrl);
                String platform = detectPlatform(cleanUrl);

                // Check direct media URL first
                if ("direct".equals(platform) || looksLikeDirectMediaPath(cleanUrl)) {
                    JSObject directInfo = probeDirectStream(cleanUrl, platform);
                    if (directInfo != null) {
                        call.resolve(directInfo);
                        return;
                    }
                }

                ensureEngineInitialized();
                tempCookie = writeTempCookies(cookiesText);

                YoutubeDLRequest request = new YoutubeDLRequest(cleanUrl);
                request.addOption("--dump-single-json");
                request.addOption("--no-playlist");
                request.addOption("--no-warnings");
                request.addOption("--no-color");
                request.addOption("--socket-timeout", "15");
                if (tempCookie != null) {
                    request.addOption("--cookies", tempCookie.getAbsolutePath());
                }
                if (validProxy != null) {
                    request.addOption("--proxy", validProxy);
                }

                String inspectId = "inspect_" + UUID.randomUUID();
                YoutubeDLResponse response = YoutubeDL.getInstance().execute(
                        request,
                        inspectId,
                        (Float p, Long eta, String line) -> Unit.INSTANCE
                );

                String out = response.getOut();
                if (out == null || out.trim().isEmpty()) {
                    throw new IllegalStateException("Could not read media metadata from source.");
                }

                JSONObject info = new JSONObject(out.trim());
                JSObject result = buildInspectResult(cleanUrl, platform, info);
                call.resolve(result);
            } catch (Exception e) {
                ClassifiedError classified = classifyException(e, detectPlatform(rawUrl));
                call.reject(classified.message, classified.code);
            } finally {
                deleteFileQuietly(tempCookie);
            }
        });
    }

    @PluginMethod
    public void startDownload(PluginCall call) {
        final String rawUrl = call.getString("url", "");
        final String format = "mp3".equalsIgnoreCase(call.getString("format", "mp4")) ? "mp3" : "mp4";
        final String qualityValue = call.getString("qualityValue", "720");
        final String qualityLabel = call.getString("qualityLabel", "720p HD");
        final String rawTitle = call.getString("title", "AYUSH_VD_Media");
        final String thumbnailUrl = call.getString("thumbnailUrl", null);
        final boolean isDirectMedia = call.getBoolean("isDirectMedia", false);
        final String resolvedMediaUrl = call.getString("resolvedMediaUrl", null);
        final String cookiesText = call.getString("cookiesText", null);
        final String proxyUrl = call.getString("proxyUrl", null);

        final String cleanUrl;
        final String validProxy;
        final String safeDirectUrl;
        try {
            cleanUrl = validatePublicHttpUrl(rawUrl);
            validProxy = validateProxyUrl(proxyUrl);
            safeDirectUrl = (resolvedMediaUrl != null && !resolvedMediaUrl.trim().isEmpty())
                    ? validatePublicHttpUrl(resolvedMediaUrl)
                    : null;
        } catch (Exception e) {
            call.reject(e.getMessage() != null ? e.getMessage() : "Invalid media URL.", "INVALID_REQUEST");
            return;
        }

        final String jobId = UUID.randomUUID().toString();
        final String platform = detectPlatform(cleanUrl);
        final String safeTitle = sanitizeFilename(rawTitle);

        ActiveJobState jobState = new ActiveJobState(jobId);
        activeJobs.put(jobId, jobState);

        JSObject initial = buildSnapshot(
                jobId, cleanUrl, safeTitle, thumbnailUrl, platform, format,
                qualityLabel, qualityValue, "queued", 0, null, 0L, null, null,
                null, null, null, null, isDirectMedia ? "direct-http" : "yt-dlp-android",
                isDirectMedia ? "Direct Stream Engine" : "On-Device Extractor (yt-dlp)",
                false, null, 0
        );
        jobState.lastSnapshot = initial;
        call.resolve(initial);

        executor.execute(() -> runDownloadJob(
                jobState, cleanUrl, format, qualityValue, qualityLabel, safeTitle,
                thumbnailUrl, platform, isDirectMedia, safeDirectUrl, cookiesText, validProxy
        ));
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        String jobId = call.getString("jobId", "");
        ActiveJobState state = activeJobs.get(jobId);
        if (state == null) {
            call.reject("Download job not found.", "NOT_FOUND");
            return;
        }
        state.canceled.set(true);
        HttpURLConnection conn = state.activeConn;
        if (conn != null) {
            try {
                conn.disconnect();
            } catch (Exception ignored) {
            }
        }
        try {
            YoutubeDL.getInstance().destroyProcessById(jobId);
        } catch (Exception ignored) {
        }

        JSObject canceledSnap = copySnapshot(state.lastSnapshot);
        canceledSnap.put("status", "canceled");
        canceledSnap.put("speedBytesPerSec", JSONObject.NULL);
        state.lastSnapshot = canceledSnap;
        notifyListeners("jobUpdate", canceledSnap);
        cleanupJobDir(jobId);
        activeJobs.remove(jobId);
        call.resolve(canceledSnap);
    }

    private void runDownloadJob(
            ActiveJobState jobState,
            String url,
            String format,
            String qualityValue,
            String qualityLabel,
            String title,
            String thumbnailUrl,
            String platform,
            boolean isDirectMedia,
            String resolvedMediaUrl,
            String cookiesText,
            String validProxy
    ) {
        File jobDir = new File(getContext().getCacheDir(), "ayush-jobs/" + jobState.jobId);
        File tempCookie = null;
        try {
            if (!jobDir.exists()) {
                //noinspection ResultOfMethodCallIgnored
                jobDir.mkdirs();
            }

            if (isDirectMedia || resolvedMediaUrl != null) {
                String target = resolvedMediaUrl != null ? resolvedMediaUrl : url;
                downloadDirectToDownloads(
                        jobState, jobDir, target, url, format, qualityValue, qualityLabel,
                        title, thumbnailUrl, platform
                );
                return;
            }

            ensureEngineInitialized();
            tempCookie = writeTempCookies(cookiesText);

            int maxAttempts = 3;
            Exception lastErr = null;
            File producedFile = null;

            for (int attempt = 0; attempt < maxAttempts; attempt++) {
                if (jobState.canceled.get()) return;
                if (attempt > 0) {
                    cleanDirContents(jobDir);
                    JSObject retrySnap = buildSnapshot(
                            jobState.jobId, url, title, thumbnailUrl, platform, format,
                            qualityLabel, qualityValue, "downloading", 0, null, 0L, null, null,
                            null, null, null, null, "yt-dlp-android", "On-Device Extractor (yt-dlp)",
                            false, null, attempt
                    );
                    emitJobUpdate(jobState, retrySnap);
                    Thread.sleep(900L * attempt);
                    if (jobState.canceled.get()) return;
                }

                JSObject startSnap = buildSnapshot(
                        jobState.jobId, url, title, thumbnailUrl, platform, format,
                        qualityLabel, qualityValue, "downloading", 2, null, 0L, null, null,
                        null, null, null, null, "yt-dlp-android", "On-Device Extractor (yt-dlp)",
                        false, null, attempt
                );
                emitJobUpdate(jobState, startSnap);

                YoutubeDLRequest req = new YoutubeDLRequest(url);
                req.addOption("--no-playlist");
                req.addOption("--no-warnings");
                req.addOption("--no-color");
                req.addOption("--newline");
                req.addOption("--progress-template",
                        "download:AYUSH_PROG|%(progress.status)s|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s");
                req.addOption("--socket-timeout", "20");
                req.addOption("--retries", "2");
                req.addOption("-o", new File(jobDir, jobState.jobId + ".%(ext)s").getAbsolutePath());

                if (tempCookie != null) {
                    req.addOption("--cookies", tempCookie.getAbsolutePath());
                }
                if (validProxy != null) {
                    req.addOption("--proxy", validProxy);
                }

                if ("mp3".equals(format)) {
                    String bitrate = Arrays.asList(AUDIO_VALUES).contains(qualityValue) ? qualityValue : "192";
                    req.addOption("-x");
                    req.addOption("--audio-format", "mp3");
                    req.addOption("--audio-quality", bitrate + "K");
                } else if ("original".equals(qualityValue)) {
                    req.addOption("-f", "bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best");
                    req.addOption("--merge-output-format", "mp4");
                } else {
                    int h = parsePositiveInt(qualityValue, 720);
                    req.addOption("-f", "bestvideo[height<=" + h + "][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<=" + h + "]+bestaudio/best[height<=" + h + "]/best");
                    req.addOption("--merge-output-format", "mp4");
                }

                final int currentAttempt = attempt;
                final long[] lastEmitAt = {0L};
                Function3<Float, Long, String, Unit> progressCb = (Float pct, Long eta, String line) -> {
                    if (jobState.canceled.get()) return Unit.INSTANCE;

                    long now = System.currentTimeMillis();
                    JSObject snap = copySnapshot(jobState.lastSnapshot);
                    snap.put("retryCount", currentAttempt);

                    boolean isProcessing = line != null && (line.contains("[Merger]")
                            || line.contains("[ExtractAudio]")
                            || line.contains("Merging formats"));
                    if (isProcessing) {
                        snap.put("status", "processing");
                        snap.put("percent", Math.max(snap.optInt("percent", 0), 96));
                        snap.put("speedBytesPerSec", JSONObject.NULL);
                        emitJobUpdate(jobState, snap);
                        lastEmitAt[0] = now;
                        return Unit.INSTANCE;
                    }

                    if (line != null && line.contains("AYUSH_PROG|")) {
                        Matcher m = BYTES_LINE_PATTERN.matcher(line);
                        if (m.find()) {
                            long dl = parseLongSafe(m.group(2), snap.optLong("downloadedBytes", 0L));
                            long total = parseLongSafe(m.group(3), parseLongSafe(m.group(4), 0L));
                            long spd = parseLongSafe(m.group(5), 0L);
                            long etaVal = parseLongSafe(m.group(6), eta != null ? eta : -1L);
                            snap.put("downloadedBytes", dl);
                            if (total > 0) snap.put("totalBytes", total);
                            if (spd > 0) snap.put("speedBytesPerSec", spd);
                            if (etaVal >= 0) snap.put("etaSeconds", etaVal);
                        }
                    }

                    if (pct != null && pct >= 0f) {
                        int scaled = Math.min(95, Math.max(1, Math.round(pct * 0.95f)));
                        snap.put("percent", scaled);
                    }
                    if (eta != null && eta >= 0L && !snap.has("etaSeconds")) {
                        snap.put("etaSeconds", eta);
                    }

                    if (now - lastEmitAt[0] >= 250) {
                        emitJobUpdate(jobState, snap);
                        lastEmitAt[0] = now;
                    }
                    return Unit.INSTANCE;
                };

                try {
                    YoutubeDL.getInstance().execute(req, jobState.jobId, progressCb);
                    if (jobState.canceled.get()) return;
                    producedFile = findFinishedFile(jobDir, jobState.jobId);
                    if (producedFile == null || !producedFile.exists() || producedFile.length() == 0) {
                        throw new IllegalStateException("Finished media file was empty or missing.");
                    }
                    lastErr = null;
                    break;
                } catch (Exception ex) {
                    if (jobState.canceled.get()) return;
                    lastErr = ex;
                    ClassifiedError classified = classifyException(ex, platform);
                    if (!isTransientCode(classified.code) || attempt >= maxAttempts - 1) {
                        throw ex;
                    }
                }
            }

            if (lastErr != null || producedFile == null) {
                throw lastErr != null ? lastErr : new IllegalStateException("Download failed.");
            }

            String ext = getExtension(producedFile.getName(), "." + format);
            String finalFileName = sanitizeFilename(title) + ext;
            String mimeType = "mp3".equalsIgnoreCase(format) ? "audio/mpeg" : "video/mp4";

            saveFileToPublicDownloads(producedFile, finalFileName, mimeType);
            long size = producedFile.length();

            JSObject doneSnap = buildSnapshot(
                    jobState.jobId, url, title, thumbnailUrl, platform, format,
                    qualityLabel, qualityValue, "completed", 100, null, size, size, 0,
                    finalFileName, size, null, null, "yt-dlp-android", "On-Device Extractor (yt-dlp)",
                    false, null, jobState.lastSnapshot.optInt("retryCount", 0)
            );
            doneSnap.put("completedAt", System.currentTimeMillis());
            emitJobUpdate(jobState, doneSnap);
        } catch (Exception e) {
            if (jobState.canceled.get()) return;
            ClassifiedError classified = classifyException(e, platform);
            JSObject failSnap = copySnapshot(jobState.lastSnapshot);
            failSnap.put("status", "failed");
            failSnap.put("speedBytesPerSec", JSONObject.NULL);
            failSnap.put("errorCode", classified.code);
            failSnap.put("errorMessage", classified.message);
            emitJobUpdate(jobState, failSnap);
        } finally {
            deleteFileQuietly(tempCookie);
            cleanupJobDir(jobState.jobId);
            activeJobs.remove(jobState.jobId);
        }
    }

    private void downloadDirectToDownloads(
            ActiveJobState jobState,
            File jobDir,
            String targetUrl,
            String sourceUrl,
            String format,
            String qualityValue,
            String qualityLabel,
            String title,
            String thumbnailUrl,
            String platform
    ) throws Exception {
        JSObject startSnap = buildSnapshot(
                jobState.jobId, sourceUrl, title, thumbnailUrl, platform, format,
                qualityLabel, qualityValue, "downloading", 1, null, 0L, null, null,
                null, null, null, null, "direct-http", "Direct Stream Engine",
                false, null, 0
        );
        emitJobUpdate(jobState, startSnap);

        HttpURLConnection conn = (HttpURLConnection) new URL(targetUrl).openConnection();
        jobState.activeConn = conn;
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(30000);
        conn.setInstanceFollowRedirects(true);
        conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36");

        int status = conn.getResponseCode();
        if (status < 200 || status >= 300) {
            throw new IllegalStateException("Remote server returned HTTP " + status + ".");
        }

        long totalBytes = parseContentLength(conn);
        String cType = conn.getContentType();
        String ext = ".mp4";
        if ("mp3".equalsIgnoreCase(format) || (cType != null && cType.contains("mpeg"))) {
            ext = ".mp3";
        } else if (cType != null && cType.contains("webm")) {
            ext = ".webm";
        }

        File tempFile = new File(jobDir, jobState.jobId + ext);
        long downloaded = 0;
        long lastEmit = 0;
        long startTime = System.currentTimeMillis();

        try (InputStream in = new BufferedInputStream(conn.getInputStream());
             FileOutputStream out = new FileOutputStream(tempFile)) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) != -1) {
                if (jobState.canceled.get()) return;
                out.write(buf, 0, n);
                downloaded += n;
                long now = System.currentTimeMillis();
                if (now - lastEmit >= 250) {
                    long elapsedSec = Math.max(1L, (now - startTime) / 1000L);
                    long speed = downloaded / elapsedSec;
                    int pct = totalBytes > 0 ? Math.min(99, (int) ((downloaded * 100L) / totalBytes)) : 25;
                    JSObject snap = copySnapshot(jobState.lastSnapshot);
                    snap.put("status", "downloading");
                    snap.put("percent", pct);
                    snap.put("downloadedBytes", downloaded);
                    if (totalBytes > 0) snap.put("totalBytes", totalBytes);
                    snap.put("speedBytesPerSec", speed);
                    emitJobUpdate(jobState, snap);
                    lastEmit = now;
                }
            }
        } finally {
            jobState.activeConn = null;
            conn.disconnect();
        }

        String finalFileName = sanitizeFilename(title) + ext;
        String mimeType = ".mp3".equals(ext) ? "audio/mpeg" : "video/mp4";
        saveFileToPublicDownloads(tempFile, finalFileName, mimeType);
        long finalSize = tempFile.length();

        JSObject doneSnap = buildSnapshot(
                jobState.jobId, sourceUrl, title, thumbnailUrl, platform, format,
                qualityLabel, qualityValue, "completed", 100, null, finalSize, finalSize, 0,
                finalFileName, finalSize, null, null, "direct-http", "Direct Stream Engine",
                false, null, 0
        );
        doneSnap.put("completedAt", System.currentTimeMillis());
        emitJobUpdate(jobState, doneSnap);
    }

    private void saveFileToPublicDownloads(File sourceFile, String displayName, String mimeType) throws Exception {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentResolver resolver = ctx.getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, displayName);
            values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/AYUSH VD");
            values.put(MediaStore.MediaColumns.IS_PENDING, 1);

            Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) {
                throw new IllegalStateException("Could not create file in Android Downloads.");
            }
            try (InputStream in = new FileInputStream(sourceFile);
                 OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) {
                    throw new IllegalStateException("Could not open Android Downloads output stream.");
                }
                byte[] buffer = new byte[16384];
                int len;
                while ((len = in.read(buffer)) != -1) {
                    out.write(buffer, 0, len);
                }
            }
            ContentValues doneValues = new ContentValues();
            doneValues.put(MediaStore.MediaColumns.IS_PENDING, 0);
            resolver.update(uri, doneValues, null, null);
        } else {
            File downloadsRoot = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            File targetDir = new File(downloadsRoot, "AYUSH VD");
            if (!targetDir.exists()) {
                //noinspection ResultOfMethodCallIgnored
                targetDir.mkdirs();
            }
            File dest = new File(targetDir, displayName);
            try (InputStream in = new FileInputStream(sourceFile);
                 OutputStream out = new FileOutputStream(dest)) {
                byte[] buffer = new byte[16384];
                int len;
                while ((len = in.read(buffer)) != -1) {
                    out.write(buffer, 0, len);
                }
            }
            MediaScannerConnection.scanFile(ctx, new String[]{dest.getAbsolutePath()}, new String[]{mimeType}, null);
        }
    }

    private JSObject probeDirectStream(String cleanUrl, String platform) {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(cleanUrl).openConnection();
            conn.setRequestMethod("HEAD");
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(8000);
            conn.setInstanceFollowRedirects(true);
            int code = conn.getResponseCode();
            if (code == 405 || code == 403) {
                conn.disconnect();
                conn = (HttpURLConnection) new URL(cleanUrl).openConnection();
                conn.setRequestMethod("GET");
                conn.setRequestProperty("Range", "bytes=0-0");
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(8000);
                code = conn.getResponseCode();
            }
            if (code < 200 || code >= 300) return null;

            String cType = conn.getContentType();
            String lowerType = cType != null ? cType.toLowerCase(Locale.US) : "";
            boolean isMedia = lowerType.startsWith("video/") || lowerType.startsWith("audio/") || looksLikeDirectMediaPath(cleanUrl);
            if (!isMedia) return null;

            long len = parseContentLength(conn);
            boolean audioOnly = lowerType.startsWith("audio/") || cleanUrl.toLowerCase(Locale.US).endsWith(".mp3") || cleanUrl.toLowerCase(Locale.US).endsWith(".m4a");

            JSArray videoQualities = new JSArray();
            for (int i = 0; i < VIDEO_VALUES.length; i++) {
                JSObject opt = new JSObject();
                opt.put("value", VIDEO_VALUES[i]);
                opt.put("label", VIDEO_LABELS[i]);
                opt.put("available", !audioOnly && "720".equals(VIDEO_VALUES[i]));
                if (!audioOnly && "720".equals(VIDEO_VALUES[i]) && len > 0) {
                    opt.put("estimatedSizeBytes", len);
                } else {
                    opt.put("estimatedSizeBytes", JSONObject.NULL);
                }
                opt.put("note", audioOnly ? "Audio stream only" : "Direct stream");
                videoQualities.put(opt);
            }
            JSObject orig = new JSObject();
            orig.put("value", "original");
            orig.put("label", "Original");
            orig.put("available", !audioOnly);
            orig.put("estimatedSizeBytes", (!audioOnly && len > 0) ? len : JSONObject.NULL);
            orig.put("note", "Direct file");
            videoQualities.put(orig);

            JSArray audioQualities = new JSArray();
            for (String av : AUDIO_VALUES) {
                JSObject opt = new JSObject();
                opt.put("value", av);
                opt.put("label", av + " kbps");
                opt.put("available", audioOnly && "192".equals(av));
                opt.put("estimatedSizeBytes", (audioOnly && "192".equals(av) && len > 0) ? len : JSONObject.NULL);
                opt.put("note", audioOnly ? "Direct audio" : "Video stream");
                audioQualities.put(opt);
            }

            URI uri = new URI(cleanUrl);
            String pathPart = uri.getPath() != null ? uri.getPath() : "";
            String baseName = pathPart.contains("/") ? pathPart.substring(pathPart.lastIndexOf('/') + 1) : "Direct_Media";
            baseName = baseName.replaceFirst("\\.[^.]+$", "");

            JSObject res = new JSObject();
            res.put("url", cleanUrl);
            res.put("title", sanitizeFilename(baseName.isEmpty() ? "Direct_Media" : baseName));
            res.put("uploader", uri.getHost() != null ? uri.getHost() : "Direct Server");
            res.put("durationSeconds", JSONObject.NULL);
            res.put("thumbnailUrl", JSONObject.NULL);
            res.put("platform", platform);
            res.put("isDirectMedia", true);
            res.put("directContentType", cType != null ? cType : "application/octet-stream");
            res.put("resolvedMediaUrl", cleanUrl);
            res.put("videoQualities", videoQualities);
            res.put("audioQualities", audioQualities);
            res.put("sourceMaxHeight", JSONObject.NULL);
            res.put("sourceAudioBitrateKbps", JSONObject.NULL);
            res.put("supportsRange", true);
            res.put("engineId", "direct-http");
            res.put("engineName", "Direct Stream Engine");
            return res;
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private JSObject buildInspectResult(String cleanUrl, String platform, JSONObject info) throws Exception {
        JSONArray formats = info.optJSONArray("formats");
        double duration = info.has("duration") && !info.isNull("duration") ? info.optDouble("duration", -1.0) : -1.0;

        int maxHeight = 0;
        List<JSONObject> videoFormats = new ArrayList<>();
        List<JSONObject> audioFormats = new ArrayList<>();
        long bestAudioSize = 0L;
        int bestAudioKbps = 0;

        if (formats != null) {
            for (int i = 0; i < formats.length(); i++) {
                JSONObject fmt = formats.optJSONObject(i);
                if (fmt == null) continue;
                String vcodec = fmt.optString("vcodec", "none");
                String acodec = fmt.optString("acodec", "none");
                int height = fmt.optInt("height", 0);

                if (!"none".equals(vcodec) && !vcodec.isEmpty() && height > 0) {
                    videoFormats.add(fmt);
                    if (height > maxHeight) maxHeight = height;
                }
                if (!"none".equals(acodec) && !acodec.isEmpty()) {
                    audioFormats.add(fmt);
                    long sz = fmt.optLong("filesize", fmt.optLong("filesize_approx", 0L));
                    if (sz > bestAudioSize) bestAudioSize = sz;
                    double abr = fmt.optDouble("abr", fmt.optDouble("tbr", 0.0));
                    if (abr > bestAudioKbps) bestAudioKbps = (int) Math.round(abr);
                }
            }
        }

        JSArray videoQualities = new JSArray();
        for (int i = 0; i < VIDEO_VALUES.length; i++) {
            int tierH = VIDEO_HEIGHTS[i];
            JSONObject bestMatch = null;
            for (JSONObject vf : videoFormats) {
                int h = vf.optInt("height", 0);
                if (h > 0 && h <= tierH && h >= (int) (tierH * 0.75)) {
                    if (bestMatch == null || h > bestMatch.optInt("height", 0)) bestMatch = vf;
                }
            }
            if (bestMatch == null && maxHeight > 0 && tierH <= maxHeight) {
                for (JSONObject vf : videoFormats) {
                    int h = vf.optInt("height", 0);
                    if (h > 0 && h <= tierH && (bestMatch == null || h > bestMatch.optInt("height", 0))) {
                        bestMatch = vf;
                    }
                }
            }
            boolean available = maxHeight > 0 && bestMatch != null && tierH <= maxHeight + 20;
            Long estSize = null;
            if (available && bestMatch != null) {
                long vSz = bestMatch.optLong("filesize", bestMatch.optLong("filesize_approx", 0L));
                String ac = bestMatch.optString("acodec", "none");
                if (vSz > 0) {
                    estSize = (!"none".equals(ac) && !ac.isEmpty()) ? vSz : (vSz + bestAudioSize);
                } else if (bestMatch.optDouble("tbr", 0.0) > 0 && duration > 0) {
                    double tbr = bestMatch.optDouble("tbr", 0.0) + (bestAudioKbps > 0 ? bestAudioKbps : 128);
                    estSize = Math.round((tbr * 1000.0 * duration) / 8.0);
                }
            }

            JSObject opt = new JSObject();
            opt.put("value", VIDEO_VALUES[i]);
            opt.put("label", VIDEO_LABELS[i]);
            opt.put("available", available);
            opt.put("estimatedSizeBytes", estSize != null ? estSize : JSONObject.NULL);
            if (!available && maxHeight > 0) {
                opt.put("note", "Max source: " + maxHeight + "p");
            }
            videoQualities.put(opt);
        }

        JSObject orig = new JSObject();
        orig.put("value", "original");
        orig.put("label", "Original");
        orig.put("available", maxHeight > 0 || !videoFormats.isEmpty());
        orig.put("estimatedSizeBytes", JSONObject.NULL);
        orig.put("note", maxHeight > 0 ? ("Source " + maxHeight + "p") : "Best source");
        videoQualities.put(orig);

        int ceiling = bestAudioKbps > 0 ? Math.max(128, Math.min(320, ((int) Math.ceil(bestAudioKbps / 64.0)) * 64 + 64)) : 192;
        JSArray audioQualities = new JSArray();
        for (int i = 0; i < AUDIO_VALUES.length; i++) {
            boolean hasAudio = !audioFormats.isEmpty();
            boolean within = hasAudio && (bestAudioKbps == 0 || AUDIO_KBPS[i] <= ceiling);
            Long est = (within && duration > 0) ? Math.round((duration * AUDIO_KBPS[i] * 1000.0) / 8.0) : null;
            JSObject aOpt = new JSObject();
            aOpt.put("value", AUDIO_VALUES[i]);
            aOpt.put("label", AUDIO_VALUES[i] + " kbps");
            aOpt.put("available", within);
            aOpt.put("estimatedSizeBytes", est != null ? est : JSONObject.NULL);
            audioQualities.put(aOpt);
        }

        String title = sanitizeFilename(info.optString("title", "AYUSH_VD_Media"));
        String uploader = info.optString("uploader",
                info.optString("channel", info.optString("creator", new URI(cleanUrl).getHost())));
        String thumb = info.optString("thumbnail", null);
        if (thumb != null && !thumb.startsWith("http")) thumb = null;

        JSObject res = new JSObject();
        res.put("url", cleanUrl);
        res.put("title", title);
        res.put("uploader", uploader != null ? uploader : platform);
        res.put("durationSeconds", duration > 0 ? Math.round(duration) : JSONObject.NULL);
        res.put("thumbnailUrl", thumb != null ? thumb : JSONObject.NULL);
        res.put("platform", platform);
        res.put("isDirectMedia", false);
        res.put("directContentType", JSONObject.NULL);
        res.put("videoQualities", videoQualities);
        res.put("audioQualities", audioQualities);
        res.put("sourceMaxHeight", maxHeight > 0 ? maxHeight : JSONObject.NULL);
        res.put("sourceAudioBitrateKbps", bestAudioKbps > 0 ? bestAudioKbps : JSONObject.NULL);
        res.put("supportsRange", true);
        res.put("engineId", "yt-dlp-android");
        res.put("engineName", "On-Device Extractor (yt-dlp)");
        return res;
    }

    private void emitJobUpdate(ActiveJobState state, JSObject snap) {
        state.lastSnapshot = snap;
        notifyListeners("jobUpdate", snap);
    }

    private static JSObject buildSnapshot(
            String jobId, String url, String title, String thumbnailUrl, String platform,
            String format, String qualityLabel, String qualityValue, String status, int percent,
            Long speedBytesPerSec, long downloadedBytes, Long totalBytes, Integer etaSeconds,
            String fileName, Long fileSizeBytes, String errorMessage, String errorCode,
            String engineId, String engineName, boolean fallbackTriggered, String fallbackReason, int retryCount
    ) {
        JSObject obj = new JSObject();
        obj.put("jobId", jobId);
        obj.put("url", url);
        obj.put("title", title);
        obj.put("thumbnailUrl", thumbnailUrl != null ? thumbnailUrl : JSONObject.NULL);
        obj.put("platform", platform);
        obj.put("format", format);
        obj.put("qualityLabel", qualityLabel);
        obj.put("qualityValue", qualityValue);
        obj.put("status", status);
        obj.put("percent", percent);
        obj.put("speedBytesPerSec", speedBytesPerSec != null ? speedBytesPerSec : JSONObject.NULL);
        obj.put("downloadedBytes", downloadedBytes);
        obj.put("totalBytes", totalBytes != null ? totalBytes : JSONObject.NULL);
        obj.put("etaSeconds", etaSeconds != null ? etaSeconds : JSONObject.NULL);
        obj.put("fileName", fileName != null ? fileName : JSONObject.NULL);
        obj.put("fileSizeBytes", fileSizeBytes != null ? fileSizeBytes : JSONObject.NULL);
        obj.put("errorMessage", errorMessage != null ? errorMessage : JSONObject.NULL);
        obj.put("errorCode", errorCode != null ? errorCode : JSONObject.NULL);
        obj.put("createdAt", System.currentTimeMillis());
        obj.put("completedAt", JSONObject.NULL);
        obj.put("engineId", engineId);
        obj.put("engineName", engineName);
        obj.put("fallbackTriggered", fallbackTriggered);
        obj.put("fallbackReason", fallbackReason != null ? fallbackReason : JSONObject.NULL);
        obj.put("retryCount", retryCount);
        return obj;
    }

    private static JSObject copySnapshot(JSObject source) {
        try {
            return JSObject.fromJSONObject(new JSONObject(source.toString()));
        } catch (Exception e) {
            return new JSObject();
        }
    }

    private static String validatePublicHttpUrl(String raw) throws Exception {
        if (raw == null || raw.trim().isEmpty() || raw.length() > 2048) {
            throw new IllegalArgumentException("Please enter a valid web URL.");
        }
        URI uri = new URI(raw.trim());
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.US) : "";
        if (!"http".equals(scheme) && !"https".equals(scheme)) {
            throw new IllegalArgumentException("Only http:// and https:// URLs are supported.");
        }
        if (uri.getUserInfo() != null) {
            throw new IllegalArgumentException("URLs containing embedded credentials are not allowed.");
        }
        String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.US) : "";
        if (host.isEmpty() || "localhost".equals(host) || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
            throw new IllegalArgumentException("Local or internal hostnames are not permitted.");
        }
        for (InetAddress addr : InetAddress.getAllByName(host)) {
            if (addr.isAnyLocalAddress() || addr.isLoopbackAddress() || addr.isSiteLocalAddress() || addr.isLinkLocalAddress() || addr.isMulticastAddress()) {
                throw new IllegalArgumentException("Private or local network addresses are not permitted.");
            }
        }
        return uri.toString();
    }

    private static String validateProxyUrl(String raw) throws Exception {
        if (raw == null || raw.trim().isEmpty()) return null;
        URI uri = new URI(raw.trim());
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.US) : "";
        if (!Arrays.asList("http", "https", "socks4", "socks5", "socks5h").contains(scheme)) {
            throw new IllegalArgumentException("Proxy URL must start with http://, https://, or socks5://.");
        }
        String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.US) : "";
        if (host.isEmpty() || "localhost".equals(host) || host.endsWith(".local")) {
            throw new IllegalArgumentException("Proxy cannot target localhost or local network.");
        }
        for (InetAddress addr : InetAddress.getAllByName(host)) {
            if (addr.isLoopbackAddress() || addr.isSiteLocalAddress() || addr.isLinkLocalAddress()) {
                throw new IllegalArgumentException("Proxy cannot point to a private IP address.");
            }
        }
        return uri.toString();
    }

    private File writeTempCookies(String cookiesText) throws Exception {
        if (cookiesText == null || cookiesText.trim().isEmpty()) return null;
        String normalized = cookiesText.replace("\r\n", "\n").trim();
        byte[] bytes = normalized.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > MAX_COOKIES_BYTES) {
            throw new IllegalArgumentException("Cookies file exceeds 512 KB limit.");
        }
        File file = new File(getContext().getCacheDir(), "cookies-" + UUID.randomUUID() + ".txt");
        try (FileOutputStream fos = new FileOutputStream(file)) {
            fos.write(bytes);
            fos.write('\n');
        }
        return file;
    }

    private static boolean looksLikeDirectMediaPath(String url) {
        String lower = url.toLowerCase(Locale.US).split("\\?")[0];
        return lower.endsWith(".mp4") || lower.endsWith(".m4a") || lower.endsWith(".mp3")
                || lower.endsWith(".webm") || lower.endsWith(".mov") || lower.endsWith(".aac") || lower.endsWith(".wav");
    }

    private static String detectPlatform(String urlStr) {
        try {
            String host = new URI(urlStr).getHost();
            if (host == null) return "direct";
            host = host.toLowerCase(Locale.US);
            if (host.contains("youtube.com") || host.contains("youtu.be")) return "youtube";
            if (host.contains("tiktok.com")) return "tiktok";
            if (host.contains("instagram.com") || host.contains("instagr.am")) return "instagram";
            if (host.contains("facebook.com") || host.contains("fb.watch") || host.contains("fb.com")) return "facebook";
            if (host.equals("x.com") || host.endsWith(".x.com") || host.contains("twitter.com")) return "twitter";
            if (host.contains("reddit.com") || host.contains("redd.it")) return "reddit";
            if (host.contains("vimeo.com")) return "vimeo";
        } catch (Exception ignored) {
        }
        return "direct";
    }

    private static String sanitizeFilename(String raw) {
        if (raw == null) return "AYUSH_VD_Media";
        String cleaned = raw.replaceAll("[<>:\"/\\\\|?*\\x00-\\x1F]", "").replaceAll("\\s+", " ").trim();
        if (cleaned.isEmpty()) return "AYUSH_VD_Media";
        return cleaned.length() > 90 ? cleaned.substring(0, 90) : cleaned;
    }

    private static File findFinishedFile(File dir, String jobId) {
        File[] files = dir.listFiles();
        if (files == null) return null;
        for (File f : files) {
            String name = f.getName();
            if (name.startsWith(jobId + ".") && !name.endsWith(".part") && !name.endsWith(".ytdl")) {
                return f;
            }
        }
        return null;
    }

    private static String getExtension(String name, String fallback) {
        int idx = name.lastIndexOf('.');
        return idx > 0 ? name.substring(idx) : fallback;
    }

    private static int parsePositiveInt(String s, int def) {
        try {
            int v = Integer.parseInt(s);
            return v > 0 ? v : def;
        } catch (Exception e) {
            return def;
        }
    }

    private static long parseLongSafe(String s, long def) {
        if (s == null) return def;
        try {
            return Math.round(Double.parseDouble(s.trim()));
        } catch (Exception e) {
            return def;
        }
    }

    private static long parseContentLength(HttpURLConnection conn) {
        if (conn == null) return -1L;
        String val = conn.getHeaderField("Content-Length");
        if (val == null || val.trim().isEmpty()) {
            int legacy = conn.getContentLength();
            return legacy > 0 ? (long) legacy : -1L;
        }
        try {
            return Long.parseLong(val.trim());
        } catch (Exception e) {
            return -1L;
        }
    }

    private static void deleteFileQuietly(File file) {
        if (file != null && file.exists()) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
        }
    }

    private static void cleanDirContents(File dir) {
        File[] files = dir.listFiles();
        if (files != null) {
            for (File f : files) deleteFileQuietly(f);
        }
    }

    private void cleanupJobDir(String jobId) {
        File jobDir = new File(getContext().getCacheDir(), "ayush-jobs/" + jobId);
        cleanDirContents(jobDir);
        deleteFileQuietly(jobDir);
    }

    private static class ClassifiedError {
        final String code;
        final String message;

        ClassifiedError(String code, String message) {
            this.code = code;
            this.message = message;
        }
    }

    private static boolean isTransientCode(String code) {
        return !Arrays.asList("AUTH_OR_BOT_CHECK", "MEDIA_PRIVATE", "DRM_PROTECTED", "UNSUPPORTED_URL", "INVALID_REQUEST").contains(code);
    }

    private static ClassifiedError classifyException(Exception e, String platform) {
        String msg = e.getMessage() != null ? e.getMessage() : "Operation failed.";
        String lower = msg.toLowerCase(Locale.US);
        if (lower.contains("sign in to confirm") || lower.contains("not a bot") || lower.contains("login required") || lower.contains("cookies") || lower.contains("http error 429")) {
            return new ClassifiedError("AUTH_OR_BOT_CHECK", platform + " requested sign-in verification. You can optionally add cookies.txt in Settings.");
        }
        if (lower.contains("private video") || lower.contains("this video is private")) {
            return new ClassifiedError("MEDIA_PRIVATE", "This video is private or restricted. Only public or authorized videos can be downloaded.");
        }
        if (lower.contains("drm") || lower.contains("widevine") || lower.contains("encrypted")) {
            return new ClassifiedError("DRM_PROTECTED", "This media is DRM-protected and cannot be downloaded.");
        }
        if (lower.contains("unsupported url")) {
            return new ClassifiedError("UNSUPPORTED_URL", "This URL does not point to a supported video or media stream.");
        }
        return new ClassifiedError("EXTRACTION_FAILED", msg);
    }
}
