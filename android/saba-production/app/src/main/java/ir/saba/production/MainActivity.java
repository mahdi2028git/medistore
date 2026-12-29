package ir.saba.production;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.TextView;

/** Thin native shell. Authentication, permissions, reporting and data remain on the existing site. */
public class MainActivity extends Activity {
 static final String HOME = "https://meditoos.ir/production";
 static final int PICK_FILE=203;
 WebView web;
 ValueCallback<Uri[]> pending;
 TextView connection;
 static boolean allowed(Uri uri){
  return uri!=null && "https".equals(uri.getScheme()) && "meditoos.ir".equalsIgnoreCase(uri.getHost())
    && uri.getUserInfo()==null && (uri.getPort()==-1 || uri.getPort()==443);
 }
 private void outside(Uri uri){
  if (!"https".equals(uri.getScheme()) || uri.getUserInfo()!=null) return;
  try { startActivity(new Intent(Intent.ACTION_VIEW,uri)); } catch (Exception ignored) {}
 }
 @Override public void onCreate(Bundle state){
  super.onCreate(state);
  FrameLayout root=new FrameLayout(this);
  root.setBackgroundColor(Color.WHITE);
  web=new WebView(this);
  WebSettings s=web.getSettings();
  s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
  s.setAllowFileAccess(false);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);
  // Content URIs selected by the system picker enable report attachments; never allow them as top-level navigation.
  s.setAllowContentAccess(true);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  s.setJavaScriptCanOpenWindowsAutomatically(false);s.setSupportMultipleWindows(false);s.setSaveFormData(false);
  CookieManager.getInstance().setAcceptCookie(true);CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
  root.addView(web,new FrameLayout.LayoutParams(-1,-1));
  connection=new TextView(this);connection.setText("ارتباط برقرار نشد. پس از برقراری اینترنت، برنامه را دوباره باز کنید.");
  connection.setTextColor(Color.rgb(164,55,49));connection.setBackgroundColor(Color.WHITE);connection.setTextSize(15);
  connection.setPadding(24,16,24,16);connection.setGravity(android.view.Gravity.CENTER);connection.setVisibility(View.GONE);
  root.addView(connection,new FrameLayout.LayoutParams(-1,-2,android.view.Gravity.TOP));
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest request){
    if(!request.isForMainFrame())return false;
    Uri uri=request.getUrl();
    if(allowed(uri)&&!"/downloads/production.apk".equals(uri.getPath()))return false;
    if(request.hasGesture())outside(uri);
    return true;
   }
   @Override public boolean shouldOverrideUrlLoading(WebView w,String url){
    Uri uri=Uri.parse(url);return !allowed(uri)||"/downloads/production.apk".equals(uri.getPath());
   }
   @Override public void onPageStarted(WebView w,String url,android.graphics.Bitmap icon){
    if(!allowed(Uri.parse(url)))w.stopLoading();else connection.setVisibility(View.GONE);
   }
   @Override public void onReceivedError(WebView w,WebResourceRequest request,WebResourceError error){
    if(request.isForMainFrame())connection.setVisibility(View.VISIBLE);
   }
   @Override public void onReceivedHttpError(WebView w,WebResourceRequest request,WebResourceResponse error){
    if(request.isForMainFrame()&&error.getStatusCode()>=500)connection.setVisibility(View.VISIBLE);
   }
   // Default WebView SSL failure behavior cancels; no certificate override.
  });
  web.setDownloadListener((url,ua,disposition,mime,length)->{Uri uri=Uri.parse(url);if(allowed(uri))outside(uri);});
  web.setWebChromeClient(new WebChromeClient(){
   @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> callback,FileChooserParams params){
    if(pending!=null)pending.onReceiveValue(null);
    pending=callback;
    try{startActivityForResult(params.createIntent(),PICK_FILE);return true;}
    catch(Exception e){pending.onReceiveValue(null);pending=null;return true;}
   }
  });
  if(Build.VERSION.SDK_INT>=30){
   getWindow().setDecorFitsSystemWindows(false);
   root.setOnApplyWindowInsetsListener((v,i)->{Insets bars=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());Insets ime=i.getInsets(WindowInsets.Type.ime());v.setPadding(bars.left,bars.top,bars.right,Math.max(bars.bottom,ime.bottom));return i;});
  }
  getWindow().setStatusBarColor(Color.rgb(8,123,117));getWindow().setNavigationBarColor(Color.WHITE);
  setContentView(root);root.requestApplyInsets();
  web.loadUrl(HOME);
 }
 @Override protected void onActivityResult(int requestCode,int resultCode,Intent data){
  super.onActivityResult(requestCode,resultCode,data);
  if(requestCode!=PICK_FILE||pending==null)return;
  Uri[] result=WebChromeClient.FileChooserParams.parseResult(resultCode,data);
  if(result!=null) for(Uri uri:result) if(uri==null||!"content".equals(uri.getScheme())){result=null;break;}
  pending.onReceiveValue(result);pending=null;
 }
 @Override public void onBackPressed(){
  if(web.canGoBack()){web.goBack();return;}
  new AlertDialog.Builder(this).setMessage("از تولیدیار خارج می‌شوید؟").setNegativeButton("بازگشت",null).setPositiveButton("خروج",(d,w)->finish()).show();
 }
 @Override protected void onDestroy(){if(pending!=null){pending.onReceiveValue(null);pending=null;}web.destroy();super.onDestroy();}
}
