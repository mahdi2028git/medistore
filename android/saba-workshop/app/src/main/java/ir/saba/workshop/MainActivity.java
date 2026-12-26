package ir.saba.workshop;
import android.app.Activity;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.*;
public class MainActivity extends Activity {
 static final String HOME="https://meditoos.ir/workshop-daily-report";
 WebView web; LinearLayout landing,offline,top; EditText link;
 String last=HOME; boolean started=false;
 boolean allowed(Uri u){
  if(!"https".equals(u.getScheme())||!"meditoos.ir".equalsIgnoreCase(u.getHost())||u.getUserInfo()!=null||(u.getPort()!=-1&&u.getPort()!=443))return false;
  return "/workshop-daily-report".equals(u.getPath())||"/login".equals(u.getPath());
 }
 void open(String mode){
  if(started){landing.setVisibility(View.GONE);web.setVisibility(View.VISIBLE);top.setVisibility(View.VISIBLE);return;}
  String value=link.getText().toString().trim();Uri u=Uri.parse(value.isEmpty()?HOME:value);
  if(!allowed(u)||!"/workshop-daily-report".equals(u.getPath())){link.setError("فقط لینک اختصاصی معتبر کارگاه");return;}
  // Existing query parameters are restricted to workshop, and the capability stays in the fragment.
  Uri.Builder b=Uri.parse(HOME).buildUpon().appendQueryParameter("mode",mode);
  String workshop=u.getQueryParameter("workshop");if("1".equals(workshop)||"2".equals(workshop))b.appendQueryParameter("workshop",workshop);
  last=b.build().toString(); // fallback contains mode/workshop only; never retain the link fragment.
  if(u.getFragment()!=null)b.encodedFragment(u.getEncodedFragment());
  started=true;landing.setVisibility(View.GONE);top.setVisibility(View.VISIBLE);web.setVisibility(View.VISIBLE);link.setText("");web.loadUrl(b.build().toString());
 }
 Button btn(String caption,Runnable task){Button b=new Button(this);b.setText(caption);b.setOnClickListener(v->task.run());return b;}
 @Override public void onCreate(Bundle state){
  super.onCreate(state);LinearLayout base=new LinearLayout(this);base.setOrientation(LinearLayout.VERTICAL);base.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);base.setBackgroundColor(Color.WHITE);
  top=new LinearLayout(this);top.setVisibility(View.GONE);top.addView(btn("بازگشت به فرم",()->{offline.setVisibility(View.GONE);if(!"/workshop-daily-report".equals(Uri.parse(web.getUrl()==null?HOME:web.getUrl()).getPath()))web.loadUrl(last);}));
  base.addView(top);FrameLayout body=new FrameLayout(this);base.addView(body,new LinearLayout.LayoutParams(-1,0,1));
  web=new WebView(this);web.setVisibility(View.GONE);WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setAllowFileAccessFromFileURLs(false);s.setAllowUniversalAccessFromFileURLs(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSaveFormData(false);
  CookieManager.getInstance().setAcceptCookie(true);CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
  body.addView(web,new FrameLayout.LayoutParams(-1,-1));
  landing=new LinearLayout(this);landing.setOrientation(1);landing.setGravity(Gravity.CENTER);landing.setPadding(24,24,24,24);landing.setBackgroundColor(Color.WHITE);
  TextView title=new TextView(this);title.setText("تولیدیار صبا");title.setTextSize(25);title.setGravity(Gravity.CENTER);landing.addView(title);
  TextView help=new TextView(this);help.setText("با حساب کارگاه وارد شوید یا در صورت نیاز لینک اختصاصی را وارد کنید.");landing.addView(help);
  link=new EditText(this);link.setSingleLine(true);link.setInputType(android.text.InputType.TYPE_CLASS_TEXT|android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD|android.text.InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);link.setHint("لینک اختصاصی (اختیاری)");link.setSaveEnabled(false);landing.addView(link,new LinearLayout.LayoutParams(-1,-2));
  landing.addView(btn("محاسبه اقلام موردنیاز",()->open("calculator")),new LinearLayout.LayoutParams(-1,-2));landing.addView(btn("ثبت تولید روز",()->open("report")),new LinearLayout.LayoutParams(-1,-2));body.addView(landing,new FrameLayout.LayoutParams(-1,-1));
  offline=new LinearLayout(this);offline.setOrientation(1);offline.setGravity(Gravity.CENTER);offline.setPadding(24,24,24,24);offline.setBackgroundColor(Color.WHITE);offline.setVisibility(View.GONE);
  TextView error=new TextView(this);error.setText("ارتباط برقرار نشد. ثبت گزارش تأیید نشده است. ابتدا اتصال را بررسی کنید؛ پیش‌نویس به‌صورت خصوصی در همین تب نگهداری می‌شود، اگر مرورگر بتواند آن را ذخیره کند.");offline.addView(error);offline.addView(btn("برگشت بدون بارگیری دوباره",()->offline.setVisibility(View.GONE)));offline.addView(btn("بارگیری دوباره",()->{offline.setVisibility(View.GONE);web.reload();}));body.addView(offline,new FrameLayout.LayoutParams(-1,-1));
  web.setWebViewClient(new WebViewClient(){
   @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){if(!r.isForMainFrame())return false;return !allowed(r.getUrl());}
   @Override public boolean shouldOverrideUrlLoading(WebView w,String u){return !allowed(Uri.parse(u));}
   @Override public void onPageStarted(WebView w,String url,android.graphics.Bitmap icon){if(!allowed(Uri.parse(url)))w.stopLoading();}
   @Override public void onReceivedError(WebView w,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame())offline.setVisibility(View.VISIBLE);}
   @Override public void onReceivedHttpError(WebView w,WebResourceRequest r,WebResourceResponse e){if(r.isForMainFrame()&&e.getStatusCode()>=500)offline.setVisibility(View.VISIBLE);}
  });
  if(Build.VERSION.SDK_INT>=30){getWindow().setDecorFitsSystemWindows(false);base.setOnApplyWindowInsetsListener((v,i)->{Insets bars=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());Insets ime=i.getInsets(WindowInsets.Type.ime());v.setPadding(bars.left,bars.top,bars.right,Math.max(bars.bottom,ime.bottom));return i;});}
  getWindow().setStatusBarColor(Color.rgb(8,123,117));getWindow().setNavigationBarColor(Color.WHITE);setContentView(base);base.requestApplyInsets();
 }
 @Override public void onBackPressed(){if(offline.getVisibility()==View.VISIBLE){offline.setVisibility(View.GONE);return;}if(started){new android.app.AlertDialog.Builder(this).setMessage("خروج از اپ ممکن است پیش‌نویس ذخیره‌نشده را از بین ببرد. ابتدا گزارش را بررسی کنید.").setNegativeButton("بازگشت",null).setPositiveButton("خروج",(d,w)->finish()).show();return;}super.onBackPressed();}
 @Override protected void onDestroy(){web.destroy();super.onDestroy();}
}
