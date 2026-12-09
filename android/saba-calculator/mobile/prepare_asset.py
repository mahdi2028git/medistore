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
assert len(html) > 40000, 'Source HTML is unexpectedly short'
mobile_css = '''
/* Mobile worker edition: keep admin inputs in DOM for original calculations,
   but do not expose formula editing to workshop operators. */
#settings,#bom,#settingsnav,nav button[onclick*="/settings"] {display:none!important}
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
html = html.replace('<main>', '''<div id="worker-banner">نسخه آفلاین آزمایشی برای کارگاه‌ها | اعداد غیرقطعی را سرپرست تولید تأیید کند. | تنظیمات فرمول فقط در سایت مدیر قابل تغییر است.</div><main>''', 1)
html = html.replace('<nav>', '<nav><button id="worker-share" type="button">اشتراک گزارش</button>', 1)
# App is a self-contained snapshot; no remote fetching and no API keys.
share_js = r"""
<script>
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
    'هزینه:', txt('cost'),
    'هشدار: تأیید نهایی با سرپرست کارگاه است.'
  ].join('\n');
  if (typeof SabaApp !== 'undefined') SabaApp.shareReport(report);
  else if (navigator.share) navigator.share({text:report}).catch(()=>{});
});
</script>
"""
html = html.replace('</html>', share_js + '</html>', 1)
output = root / 'android/saba-calculator/app/src/main/assets'
output.mkdir(parents=True, exist_ok=True)
(output/'index.html').write_text(html, encoding='utf-8')
js = re.search(r'<script>([\s\S]*?)</script>', html)
assert js is not None, 'Main JavaScript is missing'
check = root/'android/saba-calculator/mobile/generated-validate.js'
check.write_text(js.group(1), encoding='utf-8')
print(f'Offline asset prepared: {len(html):,} characters, no network resources.')
