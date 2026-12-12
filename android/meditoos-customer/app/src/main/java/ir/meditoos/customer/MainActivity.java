package ir.meditoos.customer;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.Button;
import android.widget.TextView;
import android.view.Gravity;
import android.view.View;

public class MainActivity extends Activity {
    private static final String HOME="https://meditoos.ir/";
    private WebView web;
    private LinearLayout offline;
    private String retryUrl=HOME;
    // The store uses its normal server-side sessions and order validation.
    // No Javascript bridge, no file access, and no TLS error override.
    private boolean allowed(Uri u) {
        if (!"https".equals(u.getScheme()) || !"meditoos.ir".equalsIgnoreCase(u.getHost()) || (u.getPort()!=-1 && u.getPort()!=443) || u.getUserInfo()!=null) return false;
        String p=u.getPath();
        if(p==null) return false;
        return p.equals("/") || p.equals("/cart") || p.equals("/orders") || p.equals("/account") || p.equals("/login") || p.equals("/contact") || p.matches("/products/[0-9]+/?");
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root=new FrameLayout(this);
        root.setBackgroundColor(Color.WHITE);
        web=new WebView(this);
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString()+" MeditoosCustomer/0.1");
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        root.addView(web,new FrameLayout.LayoutParams(-1,-1));
        offline=new LinearLayout(this);offline.setOrientation(LinearLayout.VERTICAL);offline.setGravity(Gravity.CENTER);offline.setPadding(24,24,24,24);offline.setBackgroundColor(Color.WHITE);
        TextView message=new TextView(this);message.setText("ارتباط با فروشگاه برقرار نشد. اینترنت را بررسی کنید.");message.setTextSize(17);message.setGravity(Gravity.CENTER);
        Button retry=new Button(this);retry.setText("تلاش دوباره");retry.setOnClickListener(v->{offline.setVisibility(View.GONE);web.loadUrl(retryUrl);});
        offline.addView(message);offline.addView(retry);offline.setVisibility(View.GONE);root.addView(offline,new FrameLayout.LayoutParams(-1,-1));
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return !allowed(r.getUrl());}
            @Override public boolean shouldOverrideUrlLoading(WebView w,String url){return !allowed(Uri.parse(url));}
            @Override public void onPageStarted(WebView w,String url,android.graphics.Bitmap icon){if(allowed(Uri.parse(url)))retryUrl=url;else w.stopLoading();}
            @Override public void onReceivedError(WebView w,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame())offline.setVisibility(View.VISIBLE);}
            @Override public void onReceivedHttpError(WebView w,WebResourceRequest r,WebResourceResponse e){if(r.isForMainFrame()&&e.getStatusCode()>=500)offline.setVisibility(View.VISIBLE);}
        });
        if(Build.VERSION.SDK_INT>=30){getWindow().setDecorFitsSystemWindows(false);root.setOnApplyWindowInsetsListener((v,i)->{Insets bars=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());Insets ime=i.getInsets(WindowInsets.Type.ime());v.setPadding(bars.left,bars.top,bars.right,Math.max(bars.bottom,ime.bottom));return i;});}
        getWindow().setStatusBarColor(Color.rgb(8,123,117));getWindow().setNavigationBarColor(Color.WHITE);
        setContentView(root);root.requestApplyInsets();web.loadUrl(HOME);
    }
    @Override public void onBackPressed(){if(offline.getVisibility()==View.VISIBLE){offline.setVisibility(View.GONE);return;}if(web.canGoBack())web.goBack();else super.onBackPressed();}
    @Override protected void onDestroy(){web.destroy();super.onDestroy();}
}
