package ir.meditoos.store;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.net.Uri;
import android.graphics.Color;
import android.widget.*;
import android.view.View;
import android.content.Intent;
public class MainActivity extends Activity {
 private static final String HOME="https://meditoos.ir/";
 private WebView web;
 private LinearLayout errorView;
 private boolean failed;
 private boolean trusted(Uri uri){return "https".equals(uri.getScheme())&&"meditoos.ir".equalsIgnoreCase(uri.getHost())&&(uri.getPort()==-1||uri.getPort()==443)&&uri.getUserInfo()==null;}
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  getWindow().setStatusBarColor(Color.rgb(16,46,66));
  getWindow().setNavigationBarColor(Color.rgb(16,46,66));
  FrameLayout root=new FrameLayout(this);
  root.setFitsSystemWindows(true);
  web=new WebView(this);
  WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  CookieManager.getInstance().setAcceptCookie(true);CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
  root.addView(web,new FrameLayout.LayoutParams(-1,-1));
  errorView=new LinearLayout(this);errorView.setOrientation(LinearLayout.VERTICAL);errorView.setGravity(android.view.Gravity.CENTER);errorView.setPadding(24,24,24,24);errorView.setBackgroundColor(Color.WHITE);errorView.setVisibility(View.GONE);
  TextView errorText=new TextView(this);errorText.setText("ارتباط با فروشگاه برقرار نشد. اینترنت را بررسی کنید.");errorText.setGravity(android.view.Gravity.CENTER);errorView.addView(errorText);
  Button retry=new Button(this);retry.setText("تلاش مجدد");retry.setOnClickListener(v->{failed=false;errorView.setVisibility(View.GONE);web.loadUrl(HOME);});errorView.addView(retry);root.addView(errorView,new FrameLayout.LayoutParams(-1,-1));
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){if(!r.isForMainFrame())return false;Uri u=r.getUrl();if(trusted(u))return false;if("https".equals(u.getScheme())&&"saba-production-planner.mahdigithub28.workers.dev".equals(u.getHost())){try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception ignored){}}return true;}
   @Override public void onReceivedError(WebView w,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame()){failed=true;errorView.setVisibility(View.VISIBLE);}}
   @Override public void onReceivedSslError(WebView w,SslErrorHandler h,android.net.http.SslError e){h.cancel();failed=true;errorView.setVisibility(View.VISIBLE);}
   @Override public void onPageFinished(WebView w,String url){if(!failed)errorView.setVisibility(View.GONE);}
  });
  setContentView(root);if(state==null||web.restoreState(state)==null)web.loadUrl(HOME);
 }
 @Override protected void onSaveInstanceState(Bundle state){super.onSaveInstanceState(state);if(web!=null)web.saveState(state);}
 @Override public void onBackPressed(){if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();}
 @Override protected void onDestroy(){if(web!=null){web.destroy();web=null;}super.onDestroy();}
}
