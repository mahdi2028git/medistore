# معماری صبا و مدیتوس — الگوهای مورد استفاده و ضمانت سازگاری

## قرارداد ثبات
- رابط Vue 3/Nuxt 3 فروشگاه، مسیرهای API، جدول‌های D1 و اپ اندروید فعلی بدون جابه‌جایی نام و ساختار باقی می‌مانند.
- ماشین‌حساب دو کارگاه صبا از همان HTML و کد محاسبات آفلاین استفاده می‌کند؛ افزودن CDN یا کتابخانه جدید برای APK مجاز نیست.
- هیچ تغییر DB یا deploy روی نسخه اصلی از این شاخه انجام نشده.

## Design Patterns
| الگو | محل فعلی | وظیفه |
| --- | --- | --- |
| **Repository** | `frontend/server/repositories/catalog-repository.js` | خواندن چهار جدول کاتالوگ بدون تکرار SQL؛ همان شکل API |
| **Strategy** | جابه‌جایی بین کارگاه ۱ و ۲ و فرمول‌های موجود در `tools/saba-production-planner.html` | انتخاب فرمول مربوط به کارگاه بدون تغییر مقدار و واحد |
| **Adapter** | `mergeCatalog` و `attachProfiles` | تبدیل داده‌های GTIN/IRC/کاتالوگ به مدل نمایش سازگار |
| **Specification** | `CheckoutSpecification` و `ProductionOrderSpecification` | سقف تعداد، شناسه کالا و شرایط معتبر فرم |
| **Factory** | `OrderFactory` و `ProductionOrderFactory` | سفارش‌های جدید با همان فیلدها و شناسه قبلی |
| **Builder** | `OrderSqlBuilder` | ساخت همان batch D1؛ ترتیب insert حفظ شده |
| **State Machine** | `OrderStateMachine` | تعریف وضعیت اولیه pending و گذارهای مجاز، بدون تغییر وضعیت سفارش واقعی |
| **Observer / Composable** | Vue 3 و event listeners فعلی در پنل/اپ | به‌روزرسانی لیست و سبد بدون وابستگی بین مدل داده و DOM |

## ساختار فولدرها
- `frontend/server/domain/`: قوانین سفارش و وضعیت‌ها
- `frontend/server/repositories/`: خواندن کاتالوگ
- `frontend/server/utils/`: سازگاری داده‌های قدیمی
- `frontend/tests/`: تست‌ها و تطبیق قرارداد API
- `tools/`: محاسبات و سفارش آفلاین صبا
- `backend/migrations/`: فقط تغییرات افزودنیِ دیتابیس
- `android/`: بسته‌بندی WebView فعلی، بدون بازنویسی

## آزمون اجباری
- سناریوهای `checkout-domain.test.js`: اعتبارسنجی فاکتور، state، batch SQL و فرم خروجی.
- `saba-orders.test.cjs`: کلید localStorage و فیلدهای قبلی، خواندن خراب، ترتیب لیست و اعتبار تعداد.
- `frontend/tests/storefront-catalog.test.js`: جست‌وجو، علاقه‌مندی، سبد BigInt، قیمت ناموجود.
- تست تولید و APK در workflowهای موجود؛ Nuxt build و Unit Test در workflow بدون deployment.
- تنها پس از اجرای تست مرورگر، بررسی روی دستگاه اندروید، و تأیید عدم تغییر رفتار قابل ادغام/انتشار است.
