package dev.goygoy.app;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.util.Base64;

import com.airbnb.lottie.LottieComposition;
import com.airbnb.lottie.LottieCompositionFactory;
import com.airbnb.lottie.LottieDrawable;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;

/** Render one visible frame locally. Regular WebP/PNG/video responses pass through unchanged. */
final class StickerPreview {
    private static final String MIME = "application/vnd.goygoy.sticker+json";
    private static final int SIZE = 384;

    private StickerPreview() {}

    static byte[] renderIfNeeded(byte[] response) {
        // Go bounds uncompressed vector data to 1 MiB. Avoid copying large media responses.
        if (response.length > 1_400_000) return response;
        String json = new String(response, StandardCharsets.UTF_8);
        if (!json.contains("vnd.goygoy.sticker+json")) return response;
        try {
            JSONObject item = new JSONObject(json);
            if (!MIME.equals(item.optString("mime"))) return response;
            byte[] data = Base64.decode(item.getString("data"), Base64.DEFAULT);
            LottieComposition composition = LottieCompositionFactory.fromJsonInputStreamSync(
                    new ByteArrayInputStream(data), null).getValue();
            if (composition != null && !composition.hasImages() && composition.getFonts().isEmpty()) {
                byte[] frame = render(composition);
                if (frame != null) {
                    return new JSONObject().put("mime", "image/png")
                            .put("data", Base64.encodeToString(frame, Base64.NO_WRAP))
                            .toString().getBytes(StandardCharsets.UTF_8);
                }
            }
        } catch (Exception | StackOverflowError ignored) {
            // A malformed animation must not hide the thumbnail or other candidates.
        }
        return "{}".getBytes(StandardCharsets.UTF_8);
    }

    private static byte[] render(LottieComposition composition) {
        LottieDrawable drawable = new LottieDrawable();
        drawable.setComposition(composition);
        int w = composition.getBounds().width(), h = composition.getBounds().height();
        if (w <= 0 || h <= 0) return null;
        float scale = (float) SIZE / Math.max(w, h);
        w = Math.max(1, Math.round(w * scale));
        h = Math.max(1, Math.round(h * scale));
        drawable.setBounds(0, 0, w, h);
        Bitmap bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        try {
            Canvas canvas = new Canvas(bitmap);
            // Some stickers start with a completely transparent frame.
            for (float progress : new float[]{.3f, .6f, 0f, .85f}) {
                bitmap.eraseColor(Color.TRANSPARENT);
                drawable.setProgress(progress);
                drawable.draw(canvas);
                if (!visible(bitmap)) continue;
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                if (bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)) return out.toByteArray();
            }
            return null;
        } finally {
            bitmap.recycle();
        }
    }

    private static boolean visible(Bitmap frame) {
        for (int y = 0; y < frame.getHeight(); y += 4) {
            for (int x = 0; x < frame.getWidth(); x += 4) {
                if (Color.alpha(frame.getPixel(x, y)) > 16) return true;
            }
        }
        return false;
    }
}
