// Manager navigation only. Server authorization remains the authority for each route.
const link=(text,href,icon='•')=>({text,href,icon})
export function sabaManagerGroups(scope){
 if(scope?.manager!==true)return []
 const admin=scope.admin===true
 return [
  {title:'تولید',items:[
   link('سفارش‌های تولید','/dashboard/saba-source-evidence?kind=order-bom','▤'),link('تقویم کارگاه ۱','/production?workshop=1','▦'),link('تقویم کارگاه ۲','/production?workshop=2','▦'),
   link('تعیین هدف','/dashboard/saba-product-targets','◎'),link('ظرفیت ساعتی','/dashboard/saba-hourly-capacity','◷'),link('گزارش ظرفیت ست بیمار','/dashboard/saba-set-capacity-report','▥'),link('تنظیمات برنامه','/dashboard/saba-production-settings','⚙')
  ]},
  {title:'گزارش‌ها',items:[link('ثبت و بررسی گزارش','/surveys','▤'),link('مستندات کاغذی','/dashboard/saba-paper-reports','▤'),link('مستندات تولید','/dashboard/saba-source-evidence','▤'),...(admin?[link('ظرفیت و منابع','/dashboard/saba-capacity-report','▥'),link('برنامه ماهانه تفصیلی','/dashboard/saba-capacity-survey?monthly=1','▦')]:[link('عملکرد واقعی','/dashboard/saba-production-review','▥')])]},
  {title:'هزینه و سفارش',items:[link('هزینه و زمان','/dashboard/saba-production-cost','▤'),...(admin?[link('سفارش مشتریان','/dashboard/saba-customer-production-orders','▤')]:[])]},
  {title:'انبار و تیم',items:[link('میز کار تیمی','/dashboard/planning','▦'),...(admin?[link('تولیدیار صبا','/dashboard/saba-production-planner/','⌘'),link('برآورد مسیر ساخت','/dashboard/saba-production-planner/#estimate','↗')]:[link('گردش انبار','/dashboard/saba-flow-review','↗')])]},
  ...(admin?[{title:'مدیریت',items:[link('دانلود اپ تولید کارگاه‌ها','/api/admin/saba-workshop-apk','↓'),link('مدیریت فروشگاه','/dashboard','▦'),link('ثبت گزارش قدیمی','/dashboard/saba-capacity-survey','▤')]}]:[])
 ]
}
export const sabaDashboardLink=link('داشبورد صبا','/dashboard/saba-management','▥')
export const sabaQuickLinks=Object.freeze([sabaDashboardLink,link('اهداف','/dashboard/saba-product-targets'),link('ظرفیت','/dashboard/saba-hourly-capacity'),link('گزارش‌ها','/surveys')])
