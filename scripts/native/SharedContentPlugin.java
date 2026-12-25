package pl.kaucjusz.app;

import android.content.ContentResolver;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;

/** Hands over links and pictures that other apps open in or share to Kaucjusz. */
@CapacitorPlugin(name = "SharedContent")
public class SharedContentPlugin extends Plugin {

    private static final int MAX_IMAGE_BYTES = 25 * 1024 * 1024;

    private Intent pending;

    /** Capacitor calls this for the intent that started the app as well. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        String action = intent.getAction();
        boolean relevant = Intent.ACTION_SEND.equals(action) || (Intent.ACTION_VIEW.equals(action) && intent.getData() != null);
        // Reopening from the list of recent apps repeats the old intent
        boolean repeated = (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (!relevant || repeated) return;
        synchronized (this) {
            pending = intent;
        }
        notifyListeners("received", new JSObject());
    }

    /** Returns the waiting content once: { text?, image?, mimeType? }, or nothing. */
    @PluginMethod
    public void take(PluginCall call) {
        final Intent intent;
        synchronized (this) {
            intent = pending;
            pending = null;
        }
        if (intent == null) {
            call.resolve(new JSObject());
            return;
        }
        execute(() -> {
            try {
                call.resolve(read(intent));
            } catch (IOException | RuntimeException e) {
                call.reject("Nie udało się odczytać udostępnionej treści", e);
            }
        });
    }

    private JSObject read(Intent intent) throws IOException {
        JSObject result = new JSObject();
        if (Intent.ACTION_VIEW.equals(intent.getAction())) {
            result.put("text", intent.getDataString());
            return result;
        }
        CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        if (text != null) result.put("text", text.toString());

        Uri stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        // Only files that the other app really shared, never a path chosen by it
        if (stream != null && ContentResolver.SCHEME_CONTENT.equals(stream.getScheme())) {
            ContentResolver resolver = getContext().getContentResolver();
            String type = resolver.getType(stream);
            if (type == null) type = intent.getType();
            if (type != null && type.startsWith("image/")) {
                result.put("image", Base64.encodeToString(readBytes(resolver, stream), Base64.NO_WRAP));
                result.put("mimeType", type);
            }
        }
        return result;
    }

    private byte[] readBytes(ContentResolver resolver, Uri uri) throws IOException {
        try (InputStream in = resolver.openInputStream(uri)) {
            if (in == null) throw new IOException("Brak pliku");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[64 * 1024];
            int n;
            while ((n = in.read(buffer)) != -1) {
                out.write(buffer, 0, n);
                if (out.size() > MAX_IMAGE_BYTES) throw new IOException("Obrazek jest za duży");
            }
            return out.toByteArray();
        }
    }
}
