package ir.saba.productioncalculator;

import android.app.Activity;
import android.content.Intent;
import android.content.ClipData;
import android.content.pm.ApplicationInfo;
import android.content.ActivityNotFoundException;
import android.util.Base64;
import android.widget.Toast;
import org.json.JSONTokener;
import org.json.JSONException;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Build;
import android.graphics.Insets;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.net.Uri;

public class MainActivity extends Activity {
    private static final String HOME = "file:///android_asset/index.html";
    private static final String SHARE_PDF = "saba-share://pdf";
    private static final String SHARE_TEXT = "saba-share://text";
    private static final int MAX_PDF = 2 * 1024 * 1024;
    private static final int MAX_TEXT = 100000;
    private WebView web;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(18, 61, 76));
        getWindow().setNavigationBarColor(Color.rgb(18, 61, 76));
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(241, 245, 248));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setUserAgentString(settings.getUserAgentString() + " SabaOfflineAndroid/1");
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (request.isForMainFrame() && request.hasGesture() && isHome(view.getUrl())) {
                    if (SHARE_PDF.equals(url)) readShare(view, true);
                    if (SHARE_TEXT.equals(url)) readShare(view, false);
                }
                return !isHome(url);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return !isHome(url);
            }
        });
        // Android 15 enforces edge-to-edge for target SDK 35. Keep the web navigation
        // above the system navigation bar and reserve the keyboard inset when visible.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            FrameLayout root = new FrameLayout(this);
            root.setBackgroundColor(Color.rgb(241, 245, 248));
            root.addView(web, new FrameLayout.LayoutParams(-1, -1));
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets ime = insets.getInsets(WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
                return insets;
            });
            setContentView(root);
            root.requestApplyInsets();
        } else {
            setContentView(web);
        }
        web.loadUrl(HOME);
    }

    private static boolean isHome(String value) {
        if (value == null) return false;
        int fragment = value.indexOf('#');
        String base = fragment < 0 ? value : value.substring(0, fragment);
        if (!HOME.equals(base) && !(HOME + "?view=monthly").equals(base)) return false;
        if (fragment < 0) return true;
        return value.substring(fragment + 1).matches("|calc|cut|processplan|guide|settings|bom|review|capacity|monthly");
    }

    private void readShare(WebView source, boolean wantsPdf) {
        final String take = wantsPdf ? "sabaTakePdf" : "sabaTakeText";
        source.evaluateJavascript("typeof window." + take + "==='function'?window." + take + "():null", result -> {
            if (web != source || !isHome(source.getUrl()) || isFinishing() || isDestroyed()) return;
            try {
                int limit = wantsPdf ? 4 * ((MAX_PDF + 2) / 3) : MAX_TEXT;
                if (result == null || result.length() > limit * (wantsPdf ? 1 : 6) + 2) throw new IOException();
                Object value = new JSONTokener(result).nextValue();
                if (!(value instanceof String)) throw new IOException();
                String payload = (String) value;
                if (payload.isEmpty() || payload.length() > limit) throw new IOException();
                Intent share = new Intent(Intent.ACTION_SEND);
                if (wantsPdf) {
                    if (!payload.matches("[A-Za-z0-9+/]+={0,2}")) throw new IOException();
                    byte[] pdf = Base64.decode(payload, Base64.NO_WRAP);
                    if (!looksLikePdf(pdf)) throw new IOException();
                    Uri uri = ReportPdfProvider.save(this, pdf);
                    share.setType("application/pdf");
                    share.putExtra(Intent.EXTRA_STREAM, uri);
                    share.setClipData(ClipData.newUri(getContentResolver(), "Saba report", uri));
                    share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                } else {
                    share.setType("text/plain");
                    share.putExtra(Intent.EXTRA_TEXT, payload);
                }
                startActivity(Intent.createChooser(share, "اشتراک گزارش تولید"));
            } catch (IOException | JSONException | IllegalArgumentException | ActivityNotFoundException e) {
                Toast.makeText(this, "فایل یا متن گزارش قابل اشتراک نیست.", Toast.LENGTH_SHORT).show();
            }
        });
    }

    private static boolean looksLikePdf(byte[] bytes) {
        if (bytes.length < 20 || bytes.length > MAX_PDF) return false;
        String start = new String(bytes, 0, 7, StandardCharsets.US_ASCII);
        String end = new String(bytes, bytes.length - 16, 16, StandardCharsets.US_ASCII);
        return "%PDF-1.".equals(start) && end.trim().endsWith("%%EOF");
    }

    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override protected void onDestroy() {
        if (web != null) {
            WebView released = web;
            web = null;
            released.destroy();
        }
        super.onDestroy();
    }
}
