#!/usr/bin/env python3
"""Bundle the approved web source as a completely offline Android WebView asset."""
from pathlib import Path
import re
root = Path(__file__).resolve().parents[3]
source = root / 'tools' / 'saba-production-planner.html'
assert source.is_file(), f'Website source not found: {source}'
html = source.read_text(encoding='utf-8')
for required in ('const data=', 'const pack=', 'const cuts=', 'const line2=', 'function calc()', 'function cutcalc()', 'کسری طول طاقه (سانتی‌متر)'):
    assert required in html, f'Critical calculator element is missing: {required}'
assert len(html) > 30000, 'Source HTML is unexpectedly short'
addon = Path(__file__).with_name('daily-planner-addon.js').read_text(encoding='utf-8')
engine, daily = addon.split('/* SABA_ANDROID_MONTHLY_INSERT */', 1)
anchor = 'render();window.scrollTo(0,0);'
assert html.count(anchor) == 1, 'Expected one insertion point inside the existing month planner'
html = html.replace(anchor, engine + '\n' + daily + '\n' + anchor, 1)
# The APK must not fetch web manifests or icons. Its icons come from Android resources.
html = re.sub(r'<link\\b[^>]*rel="(?:manifest|icon|apple-touch-icon)"[^>]*>', '', html)
mobile_css = '''
/* Mobile worker edition: keep admin inputs in DOM for original calculations,
   but do not expose formula editing to workshop operators. */
/* Local management uses the shared settings-mode navigation. */
body {font-size:16px; -webkit-text-size-adjust:100%; overflow-wrap:break-word}
header {padding:16px 14px} header h1 {font-size:21px}
main {padding:8px} section {padding:13px;margin:9px 0}
nav {position:sticky;top:0;z-index:5;background:#f1f5f8;padding:8px 0}
nav button {flex:1;min-width:100px;padding:12px 6px}
label,button,select,input {font-size:16px}
#worker-banner {background:#fff3dc;border-right:4px solid #ca8b20;padding:10px 12px;font-size:13px}
#worker-share {background:#136985;color:white;min-width:100px}
@media(max-width:600px){.grid{grid-template-columns:repeat(auto-fit,minmax(140px,1fr))}}
'''
html = html.replace('</style>', mobile_css + '</style>', 1)
html = html.replace('<main>', '''<div id="worker-banner">نسخه آفلاین آزمایشی برای کارگاه‌ها | اعداد غیرقطعی را سرپرست تولید تأیید کند. | تنظیمات این نسخه روی همین دستگاه ذخیره می‌شود.</div><main>''', 1)
html = html.replace('<nav>', '<nav><button id="worker-share" type="button">اشتراک گزارش</button>', 1)
# App is a self-contained snapshot; no remote fetching and no API keys.
share_js = r"""
<script>
window.sabaNativeShareAvailable = /SabaOfflineAndroid\/1/.test(navigator.userAgent);
document.getElementById('worker-share').addEventListener('click', function() {
  const txt = id => (document.getElementById(id)?.innerText || '').trim();
  const v = id => (document.getElementById(id)?.value || '').trim();
  const product = document.getElementById('product');
  const work = document.getElementById('work');
  const rows = [...document.querySelectorAll('#rows tr')].map(tr =>
    [...tr.querySelectorAll('td')].slice(0,5).map(x=>x.innerText.trim()).join(' | ')).join('\n');
  const report = [
    'ماشین حساب تولید صبا — گزارش آزمایشی',
    'کارگاه: '+work.options[work.selectedIndex].text,
    'محصول: '+product.options[product.selectedIndex].text,
    'تعداد سفارش: '+v('qty'),
    'کسری طاقه (سانتی متر): '+v('loss'),
    'مواد مورد نیاز:', rows,
    'بسته بندی:', txt('packing'),
    'برشکاری:', txt('cutresult'),
    'هشدار: تأیید نهایی با سرپرست کارگاه است.'
  ].join('\n');
  if (window.sabaNativeShareAvailable) {
    let pending=report.slice(0,20000);
    window.sabaTakeText=()=>{const out=pending;pending='';return out};
    location.href='saba-share://text';
  } else if (navigator.share) navigator.share({text:report}).catch(()=>{});
});
</script>
"""
html = html.replace('</html>', share_js + '</html>', 1)
output = root / 'android/saba-calculator/app/src/main/assets'
output.mkdir(parents=True, exist_ok=True)
(output/'index.html').write_text(html, encoding='utf-8')
js = re.findall(r'<script>([\s\S]*?)</script>', html)
assert js, 'Main JavaScript is missing'
check = root/'android/saba-calculator/mobile/generated-validate.js'
check.write_text('\n;\n'.join(js), encoding='utf-8')
print(f'Offline asset prepared: {len(html):,} characters, no network resources.')
