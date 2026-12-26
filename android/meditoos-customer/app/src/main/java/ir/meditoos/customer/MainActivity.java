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
    private boolean allowed(String u) {return CustomerRoutes.action(u)==CustomerRoutes.Action.INTERNAL;}
    private boolean route(String url) {
        switch(CustomerRoutes.action(url)) {
            case INTERNAL: return false;
            case GOOGLE_BROWSER:
                new android.app.AlertDialog.Builder(this).setTitle("ادامه با گوگل")
                    .setMessage("ورود گوگل فقط در مرورگر امن انجام می‌شود. حساب و نشست مرورگر جدا از برنامه است. برای ورود داخل برنامه از شماره همراه یا ایمیل و رمز استفاده کنید.")
                    .setNegativeButton("بازگشت",null)
                    .setPositiveButton("ادامه در مرورگر",(d,w)->openExternal(Intent.ACTION_VIEW,url)).show();
                return true;
            case DIAL: openExternal(Intent.ACTION_DIAL,url); return true;
            default: return true;
        }
    }
    private void openExternal(String action,String url) {
        try {startActivity(new Intent(action,Uri.parse(url)));}
        catch(android.content.ActivityNotFoundException ex){android.widget.Toast.makeText(this,"برنامه لازم در دستگاه موجود نیست",android.widget.Toast.LENGTH_LONG).show();}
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
        s.setUserAgentString(s.getUserAgentString()+" MeditoosCustomer/1.0.1");
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        root.addView(web,new FrameLayout.LayoutParams(-1,-1));
        offline=new LinearLayout(this);offline.setOrientation(LinearLayout.VERTICAL);offline.setGravity(Gravity.CENTER);offline.setPadding(24,24,24,24);offline.setBackgroundColor(Color.WHITE);
        TextView message=new TextView(this);message.setText("ارتباط با فروشگاه برقرار نشد. اینترنت را بررسی کنید.");message.setTextSize(17);message.setGravity(Gravity.CENTER);
        Button retry=new Button(this);retry.setText("تلاش دوباره");retry.setOnClickListener(v->{offline.setVisibility(View.GONE);web.loadUrl(retryUrl);});
        offline.addView(message);offline.addView(retry);offline.setVisibility(View.GONE);root.addView(offline,new FrameLayout.LayoutParams(-1,-1));
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return r.isForMainFrame() && route(r.getUrl().toString());}
            @Override public boolean shouldOverrideUrlLoading(WebView w,String url){return route(url);}
            @Override public void onPageStarted(WebView w,String url,android.graphics.Bitmap icon){if(allowed(url)){retryUrl=url;offline.setVisibility(View.GONE);}else {w.stopLoading();web.loadUrl(retryUrl);}}
            @Override public void onReceivedError(WebView w,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame())offline.setVisibility(View.VISIBLE);}
            @Override public void onReceivedSslError(WebView w,SslErrorHandler h,android.net.http.SslError e){h.cancel();offline.setVisibility(View.VISIBLE);}
            @Override public void onReceivedHttpError(WebView w,WebResourceRequest r,WebResourceResponse e){if(r.isForMainFrame()&&e.getStatusCode()>=500)offline.setVisibility(View.VISIBLE);}
        });
        if(Build.VERSION.SDK_INT>=30){getWindow().setDecorFitsSystemWindows(false);root.setOnApplyWindowInsetsListener((v,i)->{Insets bars=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());Insets ime=i.getInsets(WindowInsets.Type.ime());v.setPadding(bars.left,bars.top,bars.right,Math.max(bars.bottom,ime.bottom));return i;});}
        getWindow().setStatusBarColor(Color.rgb(8,123,117));getWindow().setNavigationBarColor(Color.WHITE);
        setContentView(root);root.requestApplyInsets();if(state==null||web.restoreState(state)==null||!allowed(web.getUrl()))web.loadUrl(HOME);
    }
    @Override protected void onSaveInstanceState(Bundle state){super.onSaveInstanceState(state);if(web!=null)web.saveState(state);}
    @Override public void onBackPressed(){if(offline.getVisibility()==View.VISIBLE){offline.setVisibility(View.GONE);return;}if(web.canGoBack())web.goBack();else super.onBackPressed();}
    @Override protected void onDestroy(){web.destroy();super.onDestroy();}
}
