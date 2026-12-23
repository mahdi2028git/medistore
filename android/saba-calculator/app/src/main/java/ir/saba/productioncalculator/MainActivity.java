package ir.saba.productioncalculator;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.os.Build;
import android.graphics.Insets;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.net.Uri;

public class MainActivity extends Activity {
    private static final String HOME = "file:///android_asset/index.html";
    private WebView web;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(18, 61, 76));
        getWindow().setNavigationBarColor(Color.rgb(18, 61, 76));
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(241, 245, 248));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isLocal(request.getUrl().toString());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return !isLocal(url);
            }
            private boolean isLocal(String url) {
                return url.startsWith(HOME) || url.startsWith("file:///android_asset/");
            }
        });
        web.addJavascriptInterface(new ShareBridge(), "SabaApp");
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

    private class ShareBridge {
        @JavascriptInterface
        public void openWorkshopReports(String workshop) {
            if (!"1".equals(workshop) && !"2".equals(workshop)) return;
            runOnUiThread(() -> {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://meditoos.ir/surveys?workshop=" + workshop))); }
                catch (android.content.ActivityNotFoundException ignored) {
                    android.widget.Toast.makeText(MainActivity.this, "مرورگر در دسترس نیست", android.widget.Toast.LENGTH_SHORT).show();
                }
            });
        }
        @JavascriptInterface
        public void shareReport(String report) {
            if (report == null || report.length() > 200000) return;
            runOnUiThread(() -> {
                Intent share = new Intent(Intent.ACTION_SEND);
                share.setType("text/plain");
                share.putExtra(Intent.EXTRA_TEXT, report);
                startActivity(Intent.createChooser(share, "اشتراک برآورد تولید"));
            });
        }
    }

    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override protected void onDestroy() {
        if (web != null) {
            web.removeJavascriptInterface("SabaApp");
            web.destroy();
        }
        super.onDestroy();
    }
}
