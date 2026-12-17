package dev.goygoy.app;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.util.Base64;

import org.json.JSONObject;
import org.junit.Test;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;

import static org.junit.Assert.*;

public class StickerPreviewTest {
    private static final String MIME = "application/vnd.goygoy.sticker+json";

    private static byte[] packet(String mime, byte[] data) throws Exception {
        return new JSONObject().put("mime", mime)
                .put("data", Base64.encodeToString(data, Base64.NO_WRAP))
                .toString().getBytes(StandardCharsets.UTF_8);
    }

    private static Bitmap rendered(byte[] packet, String mime) throws Exception {
        byte[] reply = StickerPreview.renderIfNeeded(packet);
        JSONObject item = new JSONObject(new String(reply, StandardCharsets.UTF_8));
        assertEquals(mime, item.getString("mime"));
        byte[] image = Base64.decode(item.getString("data"), Base64.DEFAULT);
        Bitmap result = BitmapFactory.decodeByteArray(image, 0, image.length);
        assertNotNull(result);
        return result;
    }

    @Test public void webpKeepsItsPixels() throws Exception {
        Bitmap sticker = Bitmap.createBitmap(60, 60, Bitmap.Config.ARGB_8888);
        sticker.eraseColor(Color.GREEN);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        assertTrue(sticker.compress(Bitmap.CompressFormat.WEBP, 100, out));
        byte[] payload = packet("image/webp", out.toByteArray());
        assertSame(payload, StickerPreview.renderIfNeeded(payload));
        Bitmap result = rendered(payload, "image/webp");
        assertTrue(Color.green(result.getPixel(30, 30)) > 230);
    }

    @Test public void vectorStickerRendersVisibleFrame() throws Exception {
        String json = """
                {"v":"5.9.0","fr":30,"ip":0,"op":60,"w":256,"h":256,
                 "layers":[{"ty":1,"ind":1,"nm":"square","sw":256,"sh":256,"sc":"#ff1945",
                   "ip":5,"op":55,"st":0,"ks":{"o":{"a":0,"k":100},"r":{"a":0,"k":0},
                   "p":{"a":0,"k":[0,0]},"a":{"a":0,"k":[0,0]},"s":{"a":0,"k":[100,100]}}}]}
                """;
        Bitmap image = rendered(packet(MIME, json.getBytes(StandardCharsets.UTF_8)), "image/png");
        assertEquals(384, image.getWidth());
        assertEquals(Color.rgb(255, 25, 69), image.getPixel(192, 192));
    }

    @Test public void malformedVectorDoesNotBecomeAWebp() throws Exception {
        byte[] bad = packet(MIME, "bad".getBytes(StandardCharsets.UTF_8));
        assertEquals("{}", new String(StickerPreview.renderIfNeeded(bad), StandardCharsets.UTF_8));
    }
}