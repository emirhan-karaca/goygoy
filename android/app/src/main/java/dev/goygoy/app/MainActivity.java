package dev.goygoy.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.*;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver;
import android.view.WindowManager;
import android.view.animation.AccelerateDecelerateInterpolator;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import androidx.activity.ComponentActivity;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.SystemBarStyle;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import org.json.JSONObject;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;

public final class MainActivity extends ComponentActivity {
    private static final int PICK = 1, SAVE = 2, REQ_NOTIF = 3;
    // Engine limit for a single TXT (compressed or plain).
    private static final long MAX_TXT_BYTES = 40L * 1024 * 1024;
    // The engine supports large media ZIP archives (tested past 90 MiB) while
    // bounding each entry; keep a higher hard stream cap so valid archives import
    // and malicious/infinite providers still cannot exhaust memory.
    private static final long MAX_ZIP_BYTES = 256L * 1024 * 1024;
    private static final String SHORTCUT_WA = "dev.goygoy.app.SHORTCUT_WA";
    private static final String SHORTCUT_FILES = "dev.goygoy.app.SHORTCUT_FILES";
    private static final String SHORTCUT_DEMO = "dev.goygoy.app.SHORTCUT_DEMO";
    private static final Uri ORIGIN = Uri.parse("https://appassets.androidplatform.net");
    private static final String INDEX = ORIGIN + "/index.html";
    private static final ExecutorService lifecycle = LinkService.commands;
    private static final ExecutorService queries = Executors.newFixedThreadPool(3);
    private static volatile boolean foreground;

    private final ExecutorService transfers = Executors.newFixedThreadPool(4);
    private final ExecutorService reactions = Executors.newFixedThreadPool(2);
    private final Map<String, InputStream> pending = new ConcurrentHashMap<>();
    private final List<JSONObject> queue = new ArrayList<>();
    private WebView web;
    private volatile boolean ready;
    private volatile boolean closed;
    private boolean notifPrompted;
    private long launchedAt;
    private String insetJs = "";
    private ValueCallback<Uri[]> fileCallback;
    private byte[] png;
    private int saveId;

    public static boolean isForeground() {
        return foreground;
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle state) {
        EdgeToEdge.enable(
                this,
                SystemBarStyle.dark(Color.TRANSPARENT),
                SystemBarStyle.dark(Color.TRANSPARENT)
        );
        super.onCreate(state);
        launchedAt = SystemClock.uptimeMillis();
        if (Build.VERSION.SDK_INT >= 31) {
            getSplashScreen().setOnExitAnimationListener(splashView -> splashView.animate()
                    .alpha(0f)
                    .scaleX(1.06f)
                    .scaleY(1.06f)
                    .setDuration(220L)
                    .setInterpolator(new AccelerateDecelerateInterpolator())
                    .withEndAction(splashView::remove)
                    .start());
        }
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        if (Build.VERSION.SDK_INT >= 29) {
            getWindow().setNavigationBarContrastEnforced(false);
            getWindow().setStatusBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
            getWindow().setAttributes(lp);
        } else if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        WindowInsetsControllerCompat ctrl = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        ctrl.setAppearanceLightStatusBars(false);
        ctrl.setAppearanceLightNavigationBars(false);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xff100e18);
        web = new WebView(this);
        web.setLayoutParams(new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.setBackgroundColor(0xff100e18);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setHapticFeedbackEnabled(true);
        root.addView(web);
        setContentView(root);
        // Hold the native Android 12+ Splash Screen briefly until the WebView finishes initial paint (zero flash).
        final View content = findViewById(android.R.id.content);
        if (content != null) {
            content.getViewTreeObserver().addOnPreDrawListener(new ViewTreeObserver.OnPreDrawListener() {
                @Override public boolean onPreDraw() {
                    if (ready || SystemClock.uptimeMillis() - launchedAt > 650L) {
                        content.getViewTreeObserver().removeOnPreDrawListener(this);
                        return true;
                    }
                    return false;
                }
            });
        }

        // Edge-to-edge: never pad the WebView container; forward safe-area & IME insets into CSS variables.
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            float d = Math.max(1f, getResources().getDisplayMetrics().density);
            float top = Math.round((bars.top / d) * 10f) / 10f;
            float bottom = Math.round((bars.bottom / d) * 10f) / 10f;
            float left = Math.round((bars.left / d) * 10f) / 10f;
            float right = Math.round((bars.right / d) * 10f) / 10f;
            float imePx = Math.max(0f, Math.round(((ime.bottom - bars.bottom) / d) * 10f) / 10f);
            insetJs = String.format(Locale.US,
                    "(function(s){s.setProperty('--sat','%.1fpx');s.setProperty('--sab','%.1fpx');"
                            + "s.setProperty('--sal','%.1fpx');s.setProperty('--sar','%.1fpx');"
                            + "s.setProperty('--ime','%.1fpx');})(document.documentElement.style);",
                    top, bottom, left, right, imePx);
            applyInsets();
            return insets;
        });

        WebSettings w = web.getSettings();
        w.setAllowFileAccess(false);
        w.setAllowContentAccess(false);
        w.setJavaScriptEnabled(true);
        w.setDomStorageEnabled(false);
        w.setCacheMode(WebSettings.LOAD_DEFAULT);
        w.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        w.setMediaPlaybackRequiresUserGesture(false);
        CookieManager.getInstance().setAcceptCookie(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri uri = r.getUrl();
                if ("GET".equals(r.getMethod()) && "https".equals(uri.getScheme())
                        && ORIGIN.getAuthority().equals(uri.getAuthority())) {
                    String path = uri.getPath();
                    if (path != null && path.startsWith("/local/")) {
                        InputStream body = pending.remove(path);
                        if (body != null) return resource("application/octet-stream", body, false);
                    } else if (path != null && path.matches("/(art/)?[a-zA-Z0-9_-]+[.](html|js|css|webp|svg|woff2)")) {
                        try {
                            return resource(mime(path), getAssets().open(path.substring(1)), true);
                        } catch (IOException ignored) { }
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                        Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageFinished(WebView v, String url) {
                if (!INDEX.equals(url)) return;
                ready = true;
                applyInsets();
                for (JSONObject item : queue) send(item);
                queue.clear();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                Intent choose = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { startActivityForResult(choose, PICK); }
                catch (ActivityNotFoundException e) { cb.onReceiveValue(null); fileCallback = null; }
                return true;
            }
        });
        web.addJavascriptInterface(new Phone(), "GoygoyPhone");
        web.loadUrl(INDEX);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                web.evaluateJavascript("window.GoygoyAndroid && GoygoyAndroid.back()", result -> {
                    if (!"true".equals(result)) moveTaskToBack(true);
                });
            }
        });
        receive(getIntent());
        transfers.execute(this::expireShares);
    }

    private void applyInsets() {
        if (!ready || closed || insetJs.isEmpty() || web == null) return;
        web.evaluateJavascript(insetJs, null);
    }

    @Override protected void onResume() {
        super.onResume();
        foreground = true;
    }

    @Override protected void onPause() {
        foreground = false;
        super.onPause();
    }

    private void maybeRequestNotifications() {
        if (Build.VERSION.SDK_INT < 33 || notifPrompted) return;
        notifPrompted = true;
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF);
        }
    }

    private static String mime(String path) {
        switch (path.substring(path.lastIndexOf('.') + 1)) {
            case "js": return "application/javascript";
            case "css": return "text/css";
            case "webp": return "image/webp";
            case "woff2": return "font/woff2";
            case "svg": return "image/svg+xml";
            default: return "text/html";
        }
    }
    private static WebResourceResponse resource(String mime, InputStream body, boolean cacheable) {
        String charset = mime.startsWith("text/") || mime.endsWith("javascript") ? "UTF-8" : null;
        // Asset URLs stay the same across app updates. Re-read the bundled
        // scripts so an older WebView cannot call a newer native protocol.
        String cache = cacheable ? "no-cache" : "no-store";
        return new WebResourceResponse(mime, charset, 200, "OK",
                Collections.singletonMap("Cache-Control", cache), body);
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        receive(intent);
    }
    private boolean allowed(Uri uri) {
        if (uri == null || !"content".equals(uri.getScheme()) || uri.getAuthority() == null) return false;
        String authority = uri.getAuthority();
        return !authority.contains("@") && !authority.equals(getPackageName() + ".cards");
    }
    private List<Uri> collect(Intent intent, boolean picker) {
        Set<Uri> files = new LinkedHashSet<>();
        if (picker) files.add(intent.getData());
        else {
            Object streams = intent.getExtras() == null ? null : intent.getExtras().get(Intent.EXTRA_STREAM);
            if (streams instanceof Uri) files.add((Uri) streams);
            if (streams instanceof ArrayList<?>) {
                for (Object value : (ArrayList<?>) streams) if (value instanceof Uri) files.add((Uri) value);
            }
        }
        ClipData clip = intent.getClipData();
        if (clip != null) for (int i = 0; i < clip.getItemCount(); i++) files.add(clip.getItemAt(i).getUri());
        files.removeIf(uri -> !allowed(uri));
        return new ArrayList<>(files);
    }
    private void receive(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (SHORTCUT_WA.equals(action) || SHORTCUT_FILES.equals(action) || SHORTCUT_DEMO.equals(action)) {
            String target = SHORTCUT_WA.equals(action) ? "wa" : SHORTCUT_FILES.equals(action) ? "files" : "demo";
            setIntent(new Intent(this, MainActivity.class));
            send(new JSONObject(MapBuilder.create(-1, "", target, "")));
            return;
        }
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) return;
        String type = intent.getType();
        if (type == null) return;
        if (Intent.ACTION_SEND.equals(action) && !("text/plain".equals(type)
                || "application/zip".equals(type) || "application/x-zip-compressed".equals(type)
                || "application/octet-stream".equals(type))) return;
        try {
            List<Uri> files = collect(intent, false);
            CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
            setIntent(new Intent(this, MainActivity.class));
            transfers.execute(() -> {
                int count = 0;
                boolean rejected = false;
                for (Uri uri : files) {
                    if (closed) return;
                    try {
                        String name = null;
                        long declaredSize = -1L;
                        try (Cursor c = getContentResolver().query(uri,
                                new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE}, null, null, null)) {
                            if (c != null && c.moveToFirst()) {
                                int nameColumn = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                                if (nameColumn >= 0 && !c.isNull(nameColumn)) name = c.getString(nameColumn);
                                int sizeColumn = c.getColumnIndex(OpenableColumns.SIZE);
                                if (sizeColumn >= 0 && !c.isNull(sizeColumn)) declaredSize = c.getLong(sizeColumn);
                            }
                        }
                        if (name == null) name = uri.getLastPathSegment();
                        if (name == null) continue;
                        String lower = name.toLowerCase(Locale.ROOT);
                        boolean zip = lower.endsWith(".zip");
                        boolean txt = lower.endsWith(".txt");
                        if (!zip && !txt) continue;
                        long limit = zip ? MAX_ZIP_BYTES : MAX_TXT_BYTES;
                        if (declaredSize > limit) {
                            String message = zip ? "ZIP dosyası çok büyük." : "Tek bir TXT dosyası en fazla 40 MB olabilir.";
                            offerError(0, name, message);
                            notifyUser(message);
                            rejected = true;
                            continue;
                        }
                        InputStream stream = getContentResolver().openInputStream(uri);
                        if (stream != null) {
                            // Never trust the provider's declared size: bound the
                            // actual stream too (including unknown/negative SIZE).
                            offer(0, new BoundedInputStream(stream, limit), name);
                            count++;
                        }
                    } catch (Exception ignored) { }
                }
                if (count == 0 && files.isEmpty() && text != null && text.toString().contains("\n")) {
                    byte[] bytes = text.toString().getBytes(StandardCharsets.UTF_8);
                    if (bytes.length > MAX_TXT_BYTES) {
                        String message = "Tek bir TXT dosyası en fazla 40 MB olabilir.";
                        offerError(0, "Sohbet.txt", message);
                        notifyUser(message);
                    } else {
                        offer(0, new BoundedInputStream(new ByteArrayInputStream(bytes), MAX_TXT_BYTES), "Sohbet.txt");
                    }
                } else if (count == 0 && !rejected) notifyUser("Paylaşımda okunabilir bir TXT veya ZIP bulunamadı.");
            });
        } catch (RuntimeException e) { notifyUser("Paylaşım açılamadı."); }
    }
    private void offerError(int id, String name, String error) {
        if (closed) return;
        send(new JSONObject(MapBuilder.create(id, "", name, error)));
    }
    private void offer(int id, InputStream stream, String name) {
        String key = "/local/" + UUID.randomUUID();
        pending.put(key, stream);
        if (closed) {
            pending.remove(key);
            try { stream.close(); } catch (IOException ignored) {}
            return;
        }
        send(new JSONObject(MapBuilder.create(id, key, name, "")));
    }
    private void send(JSONObject message) {
        runOnUiThread(() -> {
            if (closed) return;
            if (!ready) queue.add(message);
            else web.postWebMessage(new WebMessage(message.toString()), ORIGIN);
        });
    }
    private void reply(int id, String error) {
        send(new JSONObject(MapBuilder.create(id, "", "", error)));
    }
    private static final class MapBuilder {
        static Map<String,Object> create(int id, String url, String name, String error) {
            Map<String,Object> map = new HashMap<>();
            map.put("id", id);
            map.put("url", url);
            map.put("name", name);
            map.put("error", error);
            return map;
        }
    }
    // Caps the bytes read for /local/<uuid> share responses, including streams
    // with a missing, lying or endlessly growing provider size.
    private static final class BoundedInputStream extends FilterInputStream {
        private final long limit;
        private long count;

        BoundedInputStream(InputStream in, long limit) {
            super(in);
            this.limit = limit;
        }

        private IOException limitExceeded() {
            return new IOException("Dosya boyut sınırı aşıldı.");
        }

        @Override public int read() throws IOException {
            if (count >= limit) {
                int probe = super.read();
                if (probe < 0) return -1;
                throw limitExceeded();
            }
            int value = super.read();
            if (value >= 0) count++;
            return value;
        }

        @Override public int read(byte[] buffer, int offset, int length) throws IOException {
            if (length == 0) return 0;
            long remaining = limit - count;
            if (remaining <= 0) {
                int probe = super.read();
                if (probe < 0) return -1;
                throw limitExceeded();
            }
            int read = super.read(buffer, offset, (int) Math.min((long) length, remaining));
            if (read > 0) count += read;
            return read;
        }

        @Override public long skip(long amount) throws IOException {
            if (amount <= 0) return 0;
            long remaining = limit - count;
            if (remaining <= 0) {
                int probe = super.read();
                if (probe < 0) return 0;
                throw limitExceeded();
            }
            long skipped = super.skip(Math.min(amount, remaining));
            if (skipped > 0) count += skipped;
            return skipped;
        }

        @Override public int available() throws IOException {
            long remaining = limit - count;
            return remaining <= 0 ? 0 : (int) Math.min((long) super.available(), remaining);
        }
    }
    private void notifyUser(String text) {
        runOnUiThread(() -> Toast.makeText(this, text, Toast.LENGTH_LONG).show());
    }
    final class Phone {
        @JavascriptInterface public void request(String raw) {
            if (closed) return;
            try {
                JSONObject cmd = new JSONObject(raw);
                int id = cmd.getInt("requestId");
                if (id <= 0) return;
                String action = cmd.getString("action");
                switch (action) {
                    case "open":
                        runOnUiThread(() -> openWhatsApp(id, cmd.optBoolean("business")));
                        return;
                    case "copy":
                        runOnUiThread(() -> copyText(id, cmd.optString("text", "")));
                        return;
                    case "haptic":
                        runOnUiThread(() -> triggerHaptic(cmd.optString("kind", "tick")));
                        reply(id, "");
                        return;
                    case "keepScreen":
                        boolean keep = cmd.optBoolean("on", false);
                        runOnUiThread(() -> {
                            if (closed) return;
                            if (keep) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                            else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                        });
                        reply(id, "");
                        return;
                    case "save":
                    case "share":
                        transfers.execute(() -> saveCard(id, cmd, "share".equals(action)));
                        return;
                    case "connect":
                        runOnUiThread(() -> {
                            if (closed) return;
                            maybeRequestNotifications();
                            LinkService.start(MainActivity.this);
                        });
                        dispatchNative(lifecycle, id, raw, false);
                        return;
                    case "disconnect":
                        dispatchNative(lifecycle, id, raw, true);
                        return;
                    case "history-start":
                    case "fetch-older":
                    case "stop-older":
                        dispatchNative(lifecycle, id, raw, false);
                        return;
                    case "status":
                    case "search":
                    case "chats":
                    case "import":
                        dispatchNative(queries, id, raw, false);
                        return;
                    case "avatar":
                        dispatchNative(transfers, id, raw, false);
                        return;
                    case "reaction":
                        dispatchNative(reactions, id, raw, false);
                        return;
                    default: reply(id, "Geçersiz istek.");
                }
            } catch (Exception ignored) { }
        }
    }
    private void dispatchNative(Executor pool, int id, String raw, boolean stopServiceAfter) {
        pool.execute(() -> {
            if (closed && !stopServiceAfter) return;
            try {
                byte[] result = NativeLink.call(raw.getBytes(StandardCharsets.UTF_8));
                if (stopServiceAfter) LinkService.stop(MainActivity.this);
                if (result == null) throw new IllegalStateException();
                if (pool == reactions) result = StickerPreview.renderIfNeeded(result);
                offer(id, new ByteArrayInputStream(result), "");
            } catch (LinkageError | RuntimeException e) {
                if (stopServiceAfter) LinkService.stop(MainActivity.this);
                reply(id, "Bağlantı modülü açılamadı. Dosya yükle’yi kullanabilirsin.");
            }
        });
    }
    private void copyText(int id, String text) {
        if (!PairingClipboard.copy(this, text)) {
            reply(id, "Kod kopyalanamadı. WhatsApp’ta elle girebilirsin.");
            return;
        }
        triggerHaptic("confirm");
        reply(id, "");
    }
    private void triggerHaptic(String kind) {
        if (closed || web == null) return;
        int flag = HapticFeedbackConstants.CLOCK_TICK;
        if ("confirm".equals(kind)) {
            flag = Build.VERSION.SDK_INT >= 30 ? HapticFeedbackConstants.CONFIRM : HapticFeedbackConstants.CONTEXT_CLICK;
        } else if ("tap".equals(kind)) {
            flag = HapticFeedbackConstants.VIRTUAL_KEY;
        }
        web.performHapticFeedback(flag);
    }
    private void openWhatsApp(int id, boolean business) {
        String pkg = business ? "com.whatsapp.w4b" : "com.whatsapp";
        Intent launch = getPackageManager().getLaunchIntentForPackage(pkg);
        if (launch == null && !business) {
            openWhatsApp(id, true);
            return;
        }
        if (launch != null) {
            try {
                startActivity(launch.setPackage(pkg));
                reply(id, "");
                return;
            } catch (ActivityNotFoundException | SecurityException ignored) {}
        }
        reply(id, "WhatsApp’ı elle açıp Bağlı cihazlar’a git.");
    }
    private void expireShares() {
        File[] files = new File(getCacheDir(), "cards").listFiles();
        if (files == null) return;
        for (File f : files) if (System.currentTimeMillis() - f.lastModified() > 86400000) f.delete();
    }
    private static String safePngName(String raw) {
        String base = raw == null ? "" : raw.replaceAll("[^a-zA-Z0-9._-]", "-").replaceAll("-+", "-");
        if (base.isEmpty()) base = "Goygoy-" + System.currentTimeMillis() + ".png";
        if (!base.toLowerCase(Locale.ROOT).endsWith(".png")) base += ".png";
        return base;
    }
    private void saveCard(int id, JSONObject command, boolean share) {
        try {
            byte[] bytes = Base64.decode(command.getString("data"), Base64.DEFAULT);
            if (bytes.length < 8 || bytes[0] != (byte)137 || bytes[1] != 'P' || bytes[2] != 'N' || bytes[3] != 'G')
                throw new IOException();
            String fileName = safePngName(command.optString("name", ""));
            if (share) {
                File dir = new File(getCacheDir(), "cards");
                if (!dir.mkdirs() && !dir.isDirectory()) throw new IOException();
                File card = File.createTempFile("Goygoy-", ".png", dir);
                try (OutputStream out = new FileOutputStream(card)) { out.write(bytes); }
                Uri link = FileProvider.getUriForFile(this, getPackageName() + ".cards", card);
                Intent send = new Intent(Intent.ACTION_SEND).setType("image/png")
                        .putExtra(Intent.EXTRA_STREAM, link).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                send.setClipData(ClipData.newRawUri("Goygoy", link));
                runOnUiThread(() -> {
                    if (closed) return;
                    try { startActivity(Intent.createChooser(send, "Kartı paylaş")); reply(id, ""); }
                    catch (ActivityNotFoundException e) { reply(id, "Paylaşım açılamadı."); }
                });
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                // One-tap gallery save directly into Pictures/Goygoy with zero storage permissions.
                ContentValues values = new ContentValues();
                values.put(MediaStore.Images.Media.DISPLAY_NAME, fileName);
                values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Goygoy");
                values.put(MediaStore.Images.Media.IS_PENDING, 1);
                ContentResolver resolver = getContentResolver();
                Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                if (uri == null) throw new IOException();
                try {
                    try (OutputStream out = resolver.openOutputStream(uri)) {
                        if (out == null) throw new IOException();
                        out.write(bytes);
                    }
                    ContentValues done = new ContentValues();
                    done.put(MediaStore.Images.Media.IS_PENDING, 0);
                    if (resolver.update(uri, done, null, null) != 1) throw new IOException();
                } catch (IOException | RuntimeException err) {
                    resolver.delete(uri, null, null);
                    throw err;
                }
                runOnUiThread(() -> {
                    triggerHaptic("confirm");
                    Toast.makeText(this, "Galeriye kaydedildi (Pictures/Goygoy)", Toast.LENGTH_SHORT).show();
                });
                reply(id, "");
            } else {
                runOnUiThread(() -> {
                    if (closed) return;
                    if (png != null) { reply(id, "Önce diğer kartı kaydet."); return; }
                    png = bytes;
                    saveId = id;
                    Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                            .setType("image/png").putExtra(Intent.EXTRA_TITLE, fileName);
                    try { startActivityForResult(save, SAVE); }
                    catch (ActivityNotFoundException e) { png = null; reply(id, "Dosya seçici açılamadı."); }
                });
            }
        } catch (Exception e) { reply(id, "Kart kaydedilemedi."); }
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        boolean ok = result == RESULT_OK && data != null;
        if (request == PICK && fileCallback != null) {
            Uri[] picked = null;
            try { if (ok) picked = collect(data, true).toArray(new Uri[0]); }
            catch (RuntimeException ignored) {}
            fileCallback.onReceiveValue(picked);
            fileCallback = null;
        } else if (request == SAVE && png != null) {
            int id = saveId;
            byte[] bytes = png;
            png = null;
            Uri uri = ok ? data.getData() : null;
            if (!allowed(uri)) { reply(id, "cancel"); return; }
            transfers.execute(() -> {
                try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                    if (out == null) throw new IOException();
                    out.write(bytes);
                } catch (IOException | RuntimeException e) { reply(id, "Kart kaydedilemedi."); return; }
                reply(id, "");
            });
        }
    }

    @Override protected void onDestroy() {
        closed = true;
        foreground = false;
        transfers.shutdownNow();
        reactions.shutdownNow();
        for (InputStream item : pending.values()) {
            try { item.close(); } catch (IOException ignored) {}
        }
        pending.clear();
        web.removeJavascriptInterface("GoygoyPhone");
        web.destroy();
        // Do NOT kill an active pairing/sync session if Android merely evicted/recreated MainActivity!
        if (!LinkService.isActive() && isFinishing()) {
            lifecycle.execute(() -> {
                try { NativeLink.call("{\"action\":\"disconnect\"}".getBytes(StandardCharsets.UTF_8)); }
                catch (LinkageError ignored) {}
            });
        }
        super.onDestroy();
    }
}
