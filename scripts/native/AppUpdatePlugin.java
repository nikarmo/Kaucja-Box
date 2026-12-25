package pl.kaucjusz.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;

/**
 * Downloads a newer APK from the Kaucjusz page and opens the Android installer.
 * Android itself refuses an APK signed with a different key than the installed app.
 */
@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {

    private static final Pattern APK_URL = Pattern.compile("https://nikarmo\\.github\\.io/Kaucjusz/Kaucjusz-\\d+\\.apk");

    private final AtomicBoolean running = new AtomicBoolean(false);
    private volatile File waitingForPermission;

    /** Resolves with { state: "installing" | "needs-permission" | "not-newer" }; reports "progress" on the way. */
    @PluginMethod
    public void install(PluginCall call) {
        String url = call.getString("url", "");
        if (!APK_URL.matcher(url).matches()) {
            call.reject("Niedozwolony adres aktualizacji");
            return;
        }
        if (!running.compareAndSet(false, true)) {
            call.reject("Aktualizacja już trwa");
            return;
        }
        // Own thread: the shared plugin thread must stay free during a long download
        new Thread(() -> {
            try {
                call.resolve(new JSObject().put("state", downloadAndOpen(url)));
            } catch (Exception e) {
                call.reject("Nie udało się pobrać aktualizacji", e);
            } finally {
                running.set(false);
            }
        }).start();
    }

    /** Continues after the user allowed installing and came back. */
    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        File apk = waitingForPermission;
        if (apk == null || !mayInstall()) return;
        waitingForPermission = null;
        openInstaller(apk);
    }

    private String downloadAndOpen(String url) throws Exception {
        File dir = new File(getContext().getCacheDir(), "updates");
        File apk = new File(dir, url.substring(url.lastIndexOf('/') + 1));
        // A file under its final name is complete, e.g. from before the permission was granted
        if (!apk.exists()) {
            File[] old = dir.listFiles();
            if (old != null) for (File file : old) file.delete();
            download(url, dir, apk);
        }
        if (!isNewer(apk)) {
            apk.delete();
            return "not-newer";
        }
        if (!mayInstall()) {
            waitingForPermission = apk;
            openInstallPermission();
            return "needs-permission";
        }
        openInstaller(apk);
        return "installing";
    }

    private void download(String url, File dir, File apk) throws IOException {
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("Brak miejsca na plik");
        File part = new File(dir, "download.part");
        HttpURLConnection conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(15_000);
        conn.setReadTimeout(20_000);
        try {
            if (conn.getResponseCode() != 200) throw new IOException("HTTP " + conn.getResponseCode());
            long total = conn.getContentLength();
            long done = 0;
            int lastPercent = 0;
            try (InputStream in = conn.getInputStream(); OutputStream out = new FileOutputStream(part)) {
                byte[] buffer = new byte[64 * 1024];
                int n;
                while ((n = in.read(buffer)) != -1) {
                    out.write(buffer, 0, n);
                    done += n;
                    int percent = total > 0 ? (int) (done * 100 / total) : 0;
                    if (percent != lastPercent) {
                        lastPercent = percent;
                        notifyListeners("progress", new JSObject().put("percent", percent));
                    }
                }
            }
            if (total > 0 && done != total) throw new IOException("Niepełny plik: " + done + " z " + total);
            if (!part.renameTo(apk)) throw new IOException("Nie udało się zapisać pliku");
        } finally {
            conn.disconnect();
        }
    }

    private boolean isNewer(File apk) throws Exception {
        String packageName = getContext().getPackageName();
        PackageInfo info = getContext().getPackageManager().getPackageArchiveInfo(apk.getPath(), 0);
        if (info == null || !packageName.equals(info.packageName)) {
            apk.delete();
            throw new IOException("To nie jest plik Kaucjusza");
        }
        PackageInfo installed = getContext().getPackageManager().getPackageInfo(packageName, 0);
        return PackageInfoCompat.getLongVersionCode(info) > PackageInfoCompat.getLongVersionCode(installed);
    }

    private boolean mayInstall() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getContext().getPackageManager().canRequestPackageInstalls();
    }

    private void openInstallPermission() {
        Uri app = Uri.parse("package:" + getContext().getPackageName());
        getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, app));
    }

    private void openInstaller(File apk) {
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
        getActivity().startActivity(
            new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        );
    }
}
