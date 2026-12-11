# بازآرایی کم‌ریسک مدیتوس و تولیدیار صبا — ۱۴۰۵/۰۹/۲۰

## انتخاب فناوری
- فروشگاه مدیتوس: **Nuxt 3 + Vue 3** فعلی را نگه می‌داریم؛ مهاجرت به React یا فریم‌ورک دوم، بدون سود عملی و با ریسک بالای شکستن سایت/اپ همراه است.
- تولیدیار صبا: وب فعلی تک‌فایلی و محاسبات آفلاین JavaScript باقی می‌ماند، چون APK صبا همان HTML را با `mobile/prepare_asset.py` در WebView بسته‌بندی می‌کند. افزودن import/CDN جدید به این بخش با آفلاین‌بودن سازگار نیست.
- اپ مدیتوس: WebView امن فعلی همان Nuxt UI را نمایش می‌دهد؛ مهاجرت native انجام نشده است.

## الگوهای معماری اجراشده
- **Repository:** `frontend/server/repositories/catalog-repository.js` چهار SELECT خواندن کاتالوگ را با ترتیب ثابت در یک batch نگه می‌دارد؛ `readCatalog` فقط ترکیب مدل و نمای عمومی را انجام می‌دهد. ساختار خروجی API عوض نشده است.
- **Local Repository + DOM batching:** بخش سفارش‌های محلی صبا همان کلید `saba-production-orders-v1` و فیلدهای قبلی را نگه می‌دارد؛ JSON خراب یا غیرآرایه موجب کرش نمی‌شود؛ نمایش همه سفارش‌ها با DocumentFragment یک‌جا انجام می‌شود.
- **Indexed Lookup:** جست‌وجو و فیلتر علاقه‌مندی در `frontend/utils/storefront-catalog.js` و محاسبه سبد از Set/Map محلی استفاده می‌کنند. BigInt، قواعد قیمت نامشخص، کالاهای غیرفعال و ترتیب خروجی حفظ می‌شوند.

## جداول و ایندکس‌ها
- `backend/migrations/20261211_safe_read_indexes.sql`: صرفاً `CREATE INDEX IF NOT EXISTS` برای فهرست جدیدترین سفارش‌ها، سفارش‌های یک مشتری و اقلام سفارش.
- **مهاجرت عمداً روی دیتابیس زنده اجرا نشده است.** قبل از اجرا، تهیه نسخه پشتیبان، `EXPLAIN QUERY PLAN` و تست در محیط staging لازم است. از بازسازی/حذف جدول خودداری شود.
- هیچ تغییر DB، وضعیت سفارش، کاربر، موجودی، فی ریالی یا اطلاعات ورود در این PR انجام نشده است.

## کنترل عدم‌خرابی
- `frontend/tests/storefront-catalog.test.js` و `frontend/tests/catalog-repository.test.js`
- `tools/saba-production.test.cjs` و `tools/saba-orders.test.cjs`
- `android/saba-calculator/mobile/prepare_asset.py` و `node --check .../generated-validate.js`
- Nuxt build در `.github/workflows/refactor-validation.yml` تنها برای PR؛ هیچ مرحله deploy ندارد.
- اجرای نهایی اپ روی دستگاه واقعی و Smoke Test سفارش فروشگاه **قبل از merge/انتشار** ضروری است.

## حدود تغییرات
این نسخه بازآرایی زیرساختی محدود است، نه بازنویسی سایت یا تغییر طراحی ظاهری. هیچ فیچر حذف یا جایگزین نشده و تا تأیید تست‌ها نباید main یا سرویس زنده تغییر کند.
