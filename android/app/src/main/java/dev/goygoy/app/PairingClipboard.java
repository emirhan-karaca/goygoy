package dev.goygoy.app;

import android.app.KeyguardManager;
import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.Context;
import android.os.Build;
import android.os.PersistableBundle;

/** The activity and notification use the same rules for an explicit copy. */
final class PairingClipboard {
    private PairingClipboard() {}

    static boolean copy(Context context, String code) {
        if (code == null) return false;
        String plain = code.replace("-", "").trim();
        if (!plain.matches("[A-Za-z0-9]{8}")) return false;
        KeyguardManager guard = context.getSystemService(KeyguardManager.class);
        ClipboardManager clipboard = context.getSystemService(ClipboardManager.class);
        if (clipboard == null || (guard != null && guard.isDeviceLocked())) return false;
        ClipData clip = ClipData.newPlainText("Goygoy eşleştirme kodu", plain);
        PersistableBundle extras = new PersistableBundle();
        String sensitive = Build.VERSION.SDK_INT >= 33
                ? ClipDescription.EXTRA_IS_SENSITIVE : "android.content.extra.IS_SENSITIVE";
        extras.putBoolean(sensitive, true);
        clip.getDescription().setExtras(extras);
        try {
            clipboard.setPrimaryClip(clip);
            return true;
        } catch (RuntimeException unavailable) {
            return false;
        }
    }
}
