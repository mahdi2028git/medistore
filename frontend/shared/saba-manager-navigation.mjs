// Manager navigation only. Server authorization remains the authority for each route.
const link=(text,href,icon='•')=>({text,href,icon})
export function sabaManagerGroups(scope){
 if(scope?.manager!==true)return []
 const admin=scope.admin===true
 return [
  {title:'تولید',items:[
   link('سفارش‌های تولید','/production/evidence?kind=order-bom','▤'),link('تقویم کارگاه ۱','/production?workshop=1','▦'),link('تقویم کارگاه ۲','/production?workshop=2','▦'),
   link('تعیین هدف','/production/targets','◎'),link('ظرفیت ساعتی','/production/hourly-capacity','◷'),link('گزارش ظرفیت ست بیمار','/production/set-capacity','▥'),link('تنظیمات برنامه','/production/settings','⚙')
  ]},
  {title:'گزارش‌ها',items:[link('ثبت و بررسی گزارش','/production/reports','▤'),link('مستندات تولید','/production/evidence','▤'),...(admin?[link('ظرفیت و منابع','/production/capacity-report','▥'),link('برنامه ماهانه تفصیلی','/production/capacity-survey?monthly=1','▦')]:[link('عملکرد واقعی','/production/review','▥')])]},
  {title:'هزینه و سفارش',items:[link('هزینه و زمان','/production/cost','▤'),...(admin?[link('سفارش مشتریان','/production/orders','▤')]:[])]},
  {title:'انبار و ابزارها',items:[...(admin?[link('تولیدیار صبا','/production/calculator/','⌘'),link('برآورد مسیر ساخت','/production/calculator/#estimate','↗')]:[link('گردش انبار','/production/flow','↗')])]},
  ...(admin?[{title:'مدیریت',items:[link('دانلود اپ تولید کارگاه‌ها','/api/admin/saba-workshop-apk','↓'),link('ثبت گزارش قدیمی','/production/capacity-survey','▤')]}]:[])
 ]
}
export const sabaDashboardLink=link('داشبورد صبا','/production/management','▥')
export const sabaQuickLinks=Object.freeze([sabaDashboardLink,link('اهداف','/production/targets'),link('ظرفیت','/production/hourly-capacity'),link('گزارش‌ها','/production/reports')])

// Compact menus for the server-verified production scope.
export function sabaProductionMenus(scope){
 if(scope?.manager===true){
  const all=sabaManagerGroups(scope).flatMap(g=>g.items),pick=paths=>paths.flatMap(href=>all.filter(x=>x.href===href))
  const allWorkshops=scope.allowed?.includes('1')&&scope.allowed?.includes('2'),calendar=allWorkshops?'/production':'/production?workshop='+(['1','2'].includes(scope.workshop)?scope.workshop:'1')
  return [
   {title:'داشبورد',href:'/production/management',items:[sabaDashboardLink,link('ثبت تولید امروز','/production/workshop-report'),...pick(['/production/hourly-capacity','/production/set-capacity','/production/capacity-report','/production/cost','/production/review','/production/flow'])]},
   {title:'تقویم',href:calendar,items:[...(allWorkshops?[link('تقویم همه کارگاه‌ها','/production')]:[]),...pick(['/production?workshop=1','/production?workshop=2'])]},
   {title:'گزارش‌ها',href:'/production/reports',items:[...pick(['/production/reports','/production/evidence','/production/capacity-survey']),link('بررسی گزارش تولید','/production/report-review')]},
   {title:'تعیین اهداف',href:'/production/targets',items:pick(['/production/targets','/production/settings','/production/evidence?kind=order-bom','/production/orders','/production/capacity-survey?monthly=1'])}
  ]
 }
 const shops=[...new Set((scope?.allowed??[]).filter(w=>['1','2'].includes(w)))]
 if(!shops.length)return []
 const current=shops.includes(scope.workshop)?scope.workshop:shops[0]
 return [
  {title:'تقویم',href:'/production?workshop='+current,items:shops.map(w=>link('تقویم کارگاه '+(w==='1'?'۱':'۲'),'/production?workshop='+w))},
  ...(scope?.staffReadOnly===true?[]:[{title:'گزارش‌ها',href:'/production/reports',items:[link('گزارش‌ها','/production/reports'),...shops.map(w=>link('ثبت گزارش کارگاه '+(w==='1'?'۱':'۲'),'/production/workshop-report?workshop='+w))]}])
 ]
}
export function sabaProductionTools(scope){
 const staff=scope?.staffRoleManager===true?[link('مدیریت کارکنان تولید','/production/staff','◎')]:[]
 if(scope?.staffReadOnly===true)return staff
 if(scope?.manager===true){
  const all=sabaManagerGroups(scope).flatMap(g=>g.items),pick=paths=>paths.flatMap(href=>all.filter(x=>x.href===href))
  return [link('محاسبه مواد تولید','/production/workshop-report?mode=calculator'),...pick(['/production/calculator/','/production/calculator/#estimate','/api/admin/saba-workshop-apk']),...staff]
 }
 return [...[...new Set((scope?.allowed??[]).filter(w=>['1','2'].includes(w)))].map(w=>link('محاسبه مواد کارگاه '+(w==='1'?'۱':'۲'),'/production/workshop-report?mode=calculator&workshop='+w)),...staff]
}
export function sabaMenuCurrent(href,route,scope,groups=[]){
 const aliases={"/dashboard/saba-product-targets":"/production/targets","/dashboard/saba-hourly-capacity":"/production/hourly-capacity","/dashboard/saba-set-capacity-report":"/production/set-capacity","/dashboard/saba-production-settings":"/production/settings","/dashboard/saba-production-cost":"/production/cost","/dashboard/saba-paper-reports":"/production/paper-reports","/dashboard/saba-source-evidence":"/production/evidence","/dashboard/saba-management":"/production/management","/dashboard/saba-capacity-report":"/production/capacity-report","/dashboard/saba-capacity-survey":"/production/capacity-survey","/dashboard/saba-production-review":"/production/review","/dashboard/saba-customer-production-orders":"/production/orders","/dashboard/saba-flow-review":"/production/flow","/dashboard/saba-daily-report":"/production/daily-report","/dashboard/saba-cutting-daily":"/production/daily-report","/dashboard/saba-cut-formulas":"/production/cut-formulas","/dashboard/saba-operator-report-review":"/production/report-review","/dashboard/planning-legacy":"/production/team-archive","/dashboard/planning":"/production/team","/surveys":"/production/reports","/workshop-daily-report":"/production/workshop-report","/dashboard/saba-production-planner":"/production/calculator","/dashboard/production":"/production"}
 const canonical=p=>{const x=p.endsWith('/')?p.slice(0,-1):p;return aliases[x]??x}
 const url=new URL(href,'https://meditoos.ir'),path=canonical(url.pathname),current=canonical(route.path??'')
 if(path!==current)return false
 if(url.hash)return route.hash===url.hash
 const allDefault=path==='/production'&&scope?.manager===true&&scope?.allowed?.includes('1')&&scope?.allowed?.includes('2')&&!route.query?.workshop
 if(allDefault)return !url.search
 const matches=u=>[...u.searchParams].every(([key,value])=>String(route.query?.[key]??(path==='/production'&&key==='workshop'?scope?.workshop??scope?.allowed?.[0]??'':''))===value)
 if(url.search)return matches(url)&&!groups.flatMap(g=>g.items).some(l=>{const u=new URL(l.href,'https://meditoos.ir');return canonical(u.pathname)===path&&[...u.searchParams].length>[...url.searchParams].length&&matches(u)})
 if(route.hash&&groups.flatMap(g=>g.items).some(l=>{const u=new URL(l.href,'https://meditoos.ir');return canonical(u.pathname)===path&&u.hash===route.hash}))return false
 return !groups.flatMap(g=>g.items).some(l=>{const u=new URL(l.href,'https://meditoos.ir');return canonical(u.pathname)===path&&u.search&&matches(u)})
}
