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

// Compact menus for the server-verified production scope.
export function sabaProductionMenus(scope){
 if(scope?.manager===true){
  const all=sabaManagerGroups(scope).flatMap(g=>g.items),pick=paths=>paths.flatMap(href=>all.filter(x=>x.href===href))
  return [
   {title:'برنامه تولید',items:[sabaDashboardLink,...pick(['/production?workshop=1','/production?workshop=2','/dashboard/saba-source-evidence?kind=order-bom','/dashboard/saba-customer-production-orders','/dashboard/saba-capacity-survey?monthly=1'])]},
   {title:'ثبت و گزارش',items:pick(['/surveys','/dashboard/saba-paper-reports','/dashboard/saba-source-evidence','/dashboard/saba-production-review','/dashboard/saba-capacity-survey'])},
   {title:'هدف و ظرفیت',items:pick(['/dashboard/saba-product-targets','/dashboard/saba-hourly-capacity','/dashboard/saba-set-capacity-report','/dashboard/saba-capacity-report','/dashboard/saba-production-settings','/dashboard/saba-production-cost'])},
   {title:'ابزارها',items:[link('محاسبه مواد تولید','/workshop-daily-report?mode=calculator'),...pick(['/dashboard/planning','/dashboard/saba-flow-review','/dashboard/saba-production-planner/','/dashboard/saba-production-planner/#estimate','/api/admin/saba-workshop-apk','/dashboard'])]}
  ].filter(g=>g.items.length)
 }
 const allowed=(scope?.allowed??[]).filter(w=>['1','2'].includes(w))
 if(!allowed.length)return []
 const shops=[...new Set(allowed)]
 return [
  {title:'برنامه تولید',items:shops.map(w=>link('تقویم کارگاه '+(w==='1'?'۱':'۲'),'/production?workshop='+w))},
  {title:'ثبت و گزارش',items:[link('گزارش‌ها','/surveys'),...shops.map(w=>link('ثبت گزارش کارگاه '+(w==='1'?'۱':'۲'),'/workshop-daily-report?workshop='+w))]},
  {title:'ابزارها',items:shops.map(w=>link('محاسبه مواد کارگاه '+(w==='1'?'۱':'۲'),'/workshop-daily-report?mode=calculator&workshop='+w))}
 ]
}
export function sabaMenuCurrent(href,route,scope,groups=[]){
 const canonical=p=>{const x=p.endsWith('/')?p.slice(0,-1):p;return x==='/dashboard/production'?'/production':x}
 const url=new URL(href,'https://meditoos.ir'),path=canonical(url.pathname),current=canonical(route.path??'')
 if(path!==current)return false
 if(url.hash)return route.hash===url.hash
 const matches=u=>[...u.searchParams].every(([key,value])=>String(route.query?.[key]??(path==='/production'&&key==='workshop'?scope?.workshop??scope?.allowed?.[0]??'':''))===value)
 if(url.search)return matches(url)&&!groups.flatMap(g=>g.items).some(l=>{const u=new URL(l.href,'https://meditoos.ir');return canonical(u.pathname)===path&&[...u.searchParams].length>[...url.searchParams].length&&matches(u)})
 if(route.hash&&groups.flatMap(g=>g.items).some(l=>{const u=new URL(l.href,'https://meditoos.ir');return canonical(u.pathname)===path&&u.hash===route.hash}))return false
 return !groups.flatMap(g=>g.items).some(l=>{const u=new URL(l.href,'https://meditoos.ir');return canonical(u.pathname)===path&&u.search&&matches(u)})
}
